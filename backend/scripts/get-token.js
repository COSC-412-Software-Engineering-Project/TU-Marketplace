'use strict';

/**
 * Logs in a (demo) user with Supabase and prints the access token, for Postman/curl.
 *
 *   npm run get-token -- demo.seller@students.towson.edu
 *   (asks for the password; or set DEMO_PASSWORD in backend/.env)
 *
 * Never commit passwords. Tokens expire after about an hour; just run this again.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });
const readline = require('readline');
const { createClient } = require('@supabase/supabase-js');

function ask(question, hidden) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      rl._writeToOutput = (s) => {
        if (s.includes(question)) rl.output.write(s);
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      resolve(answer.trim());
    });
  });
}

(async () => {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!url || !key) {
    console.error('Set SUPABASE_URL and SUPABASE_ANON_KEY in backend/.env first.');
    process.exit(1);
  }
  const email = process.argv[2] || process.env.DEMO_EMAIL || (await ask('Email: '));
  const password = process.env.DEMO_PASSWORD || (await ask('Password: ', true));

  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    console.error(`Login failed: ${error.message}`);
    process.exit(1);
  }
  console.log(`\nUser ID: ${data.user.id}`);
  console.log(`Expires: ${new Date(data.session.expires_at * 1000).toLocaleString()}\n`);
  console.log(data.session.access_token);
})();
