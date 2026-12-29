/* storage.js - chooses the data layer according to js/config.js. Must load after db.js and supabase-adapter.js */
const DB = APP_CONFIG.storage === 'supabase' ? SupabaseDB() : LocalDB;
