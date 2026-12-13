/* Quiz Quest · 雲端連線（Supabase + Google 登入），做法跟「問號群島」一樣：
   大人用 Google 登入，全家孩子的進度存在 quiz_saves 同一筆（一個帳號一筆）。
   這個檔只管登入和讀寫那一筆；怎麼把兩台裝置的進度合在一起，在 js/sync.js。
   沒設定 js/config.js、或開在別的網頁框框裡（例如試玩預覽），就只存在這台裝置。 */
window.Cloud = (() => {
  const cfg = window.QUIZ_CLOUD || {};
  const framed = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
  const configured = !!(cfg.url && cfg.key);
  const SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.97.0/+esm';
  const TABLE = 'quiz_saves';

  let sb = null, loading = null, user = null;
  const subs = [];
  const C = {
    configured, framed, site: cfg.site || '',
    get canLogin() { return configured && !framed; },
    get user() { return user; },
    state: configured ? 'loading' : 'off',   // off | loading | out | syncing | ok | error | notable
    lastSync: null,
    error: '',
    onChange(f) { subs.push(f); },
  };
  const emit = ev => subs.forEach(f => { try { f(ev, C); } catch (e) { console.error(e); } });
  C.set = (state, error = '') => { C.state = state; C.error = error; emit('state'); };

  function client() {
    if (!loading) loading = import(SDK).then(m => {
      sb = m.createClient(cfg.url, cfg.key, {
        // 自己的 storageKey：同一個 github.io 網域上的問號群島登入，不會跟這裡混在一起
        auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true, storageKey: 'quizquest-auth' }
      });
      return sb;
    });
    return loading;
  }

  // Google 登入回來時網址會帶 ?code=…；交換完登入狀態就把它清掉
  function cleanUrl() {
    const u = new URL(location.href);
    const err = u.searchParams.get('error_description') || u.searchParams.get('error');
    if (!u.searchParams.has('code') && !err) return '';
    ['code', 'error', 'error_code', 'error_description', 'state'].forEach(k => u.searchParams.delete(k));
    history.replaceState(null, '', u.pathname + u.search + u.hash);
    return err || '';
  }

  C.start = async () => {
    if (!configured) return;
    if (framed) { C.set('out'); return; }
    try {
      await client();
      sb.auth.onAuthStateChange((ev, session) => {
        const was = user && user.id;
        user = session ? session.user : null;
        // 不要在這個回呼裡直接呼叫 Supabase（官方建議），用 setTimeout 讓出去
        setTimeout(() => {
          if (user && (ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION') && was !== user.id) emit('signin');
          else if (!user && ev !== 'TOKEN_REFRESHED') { C.set('out'); emit('signout'); }
        }, 0);
      });
      const { data } = await sb.auth.getSession();
      const err = cleanUrl();
      if (err) C.set('error', '登入沒有完成：' + err);
      else if (!data.session) C.set('out');
    } catch (e) {
      console.error(e); cleanUrl(); C.set('error', '連不上雲端，進度先存在這台裝置。');
    }
  };

  C.signIn = async () => {
    if (!C.canLogin) return;
    await client();
    try { sessionStorage.setItem('quizquest-signin', '1'); } catch (e) { /* */ }
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } }
    });
    if (error) C.set('error', '登入沒有完成：' + error.message);
  };
  // 剛從 Google 登入回來（不是重新整理時自動登入）
  C.justSignedIn = () => {
    try { const v = sessionStorage.getItem('quizquest-signin'); sessionStorage.removeItem('quizquest-signin'); return !!v; } catch (e) { return false; }
  };

  C.signOut = async () => { if (sb) await sb.auth.signOut(); user = null; C.set('out'); emit('signout'); };

  C.name = () => {
    const u = C.user; if (!u) return '';
    const m = u.user_metadata || {};
    return m.full_name || m.name || (u.email || '').replace(/@.*/, '');
  };
  C.email = () => (C.user && C.user.email) || '';
  C.avatar = () => { const u = C.user; return (u && u.user_metadata && (u.user_metadata.avatar_url || u.user_metadata.picture)) || ''; };

  const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || ''));
  C.fail = e => {
    console.error(e);
    C.set(missing(e) ? 'notable' : 'error', missing(e) ? '雲端資料表還沒建好（要先在 Supabase 執行 supabase/quiz_setup.sql）。' : '雲端存檔失敗，進度先存在這台裝置，等一下會再試。');
  };

  // 讀雲端那一筆：{ data, rev }，還沒有就回 null
  C.pull = async () => {
    if (!user) return null;
    const { data, error } = await sb.from(TABLE).select('data, rev').eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    return data;
  };

  // 寫回雲端，只在雲端還是我們剛剛讀到的那一版（rev）時才寫；
  // 別台裝置剛好先寫了，就回 false，讓 sync.js 重讀、重合併再寫
  C.push = async (state, rev) => {
    if (!user) return false;
    const now = new Date().toISOString();
    if (rev == null) {
      const { error } = await sb.from(TABLE).insert({ user_id: user.id, data: state, rev: 1, updated_at: now });
      if (error && error.code === '23505') return false;
      if (error) throw error;
      return true;
    }
    const { data, error } = await sb.from(TABLE).update({ data: state, rev: rev + 1, updated_at: now })
      .eq('user_id', user.id).eq('rev', rev).select('rev');
    if (error) throw error;
    return !!(data && data.length);
  };

  return C;
})();
