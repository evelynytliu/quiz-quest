/* 雲端存檔設定（Supabase）：跟「問號群島」、kiddolens 共用同一個 Supabase 專案，
   資料放在自己的 quiz_saves 資料表（建表的 SQL 在 supabase/quiz_setup.sql）。
   這兩個值本來就是公開給瀏覽器用的；資料安全靠資料表的 RLS 規則：每個帳號只能讀寫自己的資料。
   兩個值留空，遊戲就只存在這台裝置，不顯示登入。 */
window.QUIZ_CLOUD = {
  url: 'https://oyqsqtscblflfnutqayj.supabase.co',
  key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im95cXNxdHNjYmxmbGZudXRxYXlqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjY5ODc2NDQsImV4cCI6MjA4MjU2MzY0NH0.RlrfIiaYgajVusfm6eI9uSlB-0EIRsN7OpNvjPH0C0c',
  site: 'https://evelynytliu.github.io/quiz-quest/'
};
