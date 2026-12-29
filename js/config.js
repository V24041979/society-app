/* ==========================================================================
   config.js  -  THE ONLY FILE YOU EDIT TO SWITCH THE APP TO SUPABASE
   --------------------------------------------------------------------------
   storage: 'local'     -> data kept inside this browser only (testing / training)
            'supabase'  -> data kept in your Supabase database (real use by all members)

   Where to find the two Supabase values:
   Supabase Dashboard > Project Settings (gear icon) > API
     Project URL            -> supabaseUrl
     anon / publishable key -> supabaseKey      (NEVER use the "service_role" / "secret" key here)
   ========================================================================== */
const APP_CONFIG = {
  storage: 'supabase',
  supabaseUrl: 'https://tjldkhegvwsekqwowtxr.supabase.co',
  supabaseKey: 'sb_publishable_4CgDoSci-icdDdGd7R662g_qCqJNxxW',
  loginDomain: 'ytccms.app'      // hidden e-mail domain used for logins; keep it the same as in the Edge Function
};

// Load the Supabase library only when it is needed
if (APP_CONFIG.storage === 'supabase') document.write('<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"><\/script>');
