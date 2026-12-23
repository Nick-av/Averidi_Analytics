// One command to run Averidi Dashboard behind the Averidi website: npm run averidi:start
// - First run prepares the private development database (npm run dev:setup).
// - Builds the app and starts the web app plus the background worker.
// - Website origin is port 3000; the Dashboard upstream remains on port 3002.
// - Works in GitHub Codespaces (website HTTPS via forwarded port 3000) and locally (website http://localhost:3000).
// - Without an email provider, account verification links are printed in this terminal.
// - Google Sheets is enabled once `npm run averidi:google-sheets` has saved an OAuth client.
import {spawn,spawnSync} from 'node:child_process';
import {existsSync,readFileSync,lstatSync} from 'node:fs';
import http from 'node:http';import net from 'node:net';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readyDevelopmentRuntime} from './development/ready.mjs';
import {standaloneCodespacesSettings} from './development/standalone.mjs';
import {emailEnvironment,readDevelopmentEmail} from './development/email.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const children=[];let stopping=false;
const stop=()=>{if(stopping)return;stopping=true;for(const c of children){try{process.kill(-c.pid,'SIGTERM');}catch{c.kill('SIGTERM');}}setTimeout(()=>process.exit(process.exitCode??0),3000).unref();};
process.once('SIGINT',stop);process.once('SIGTERM',stop);
const run=(cmd,args,env)=>{const r=spawnSync(cmd,args,{cwd:root,env,stdio:'inherit'});if(r.status!==0)throw Error(`${[cmd,...args].join(' ')} failed.`);};
try{
 if(process.versions.node.split('.')[0]!=='22')throw Error('Averidi needs Node 22. In Codespaces run: nvm install 22 && nvm use 22');
 if(!existsSync(path.join(root,'node_modules')))run('npm',['ci'],process.env);
 if(!existsSync(path.join(root,'.local/development/runtime.json'))){console.log('First run: preparing the private development database...');run('npm',['run','dev:setup'],process.env);}
 const env=await readyDevelopmentRuntime(root);
 const codespaces=process.env.CODESPACES==='true';
 if(codespaces)Object.assign(env,standaloneCodespacesSettings());
 else Object.assign(env,{NODE_ENV:'development',DASHBOARD_PUBLIC_ORIGIN:'http://localhost:3000',DASHBOARD_PUBLIC_URL:'http://localhost:3000',DASHBOARD_RELEASE_MODE:'GENERAL',DASHBOARD_BETA_WORKSPACE_IDS:''});
 const origin=env.DASHBOARD_PUBLIC_ORIGIN;
 // Email: use the Dashboard's Resend settings when present, otherwise print links in this terminal.
 // Sources, in order: Codespaces secrets / shell variables, then the private development email file.
 let email={},emailNote='';
 if(process.env.RESEND_API_KEY&&process.env.EMAIL_FROM){
  try{email=emailEnvironment({RESEND_API_KEY:process.env.RESEND_API_KEY,EMAIL_FROM:process.env.EMAIL_FROM,ADMIN_EMAIL:process.env.ADMIN_EMAIL,DASHBOARD_PUBLIC_URL:origin},origin);}catch(error){emailNote=`Resend settings found but not used: ${error.message}`;}
 }else{
  try{email=await readDevelopmentEmail(root,origin);}catch(error){emailNote=`Saved email settings not used: ${error.message}`;}
 }
 if(email.RESEND_API_KEY)Object.assign(env,email);else env.DASHBOARD_DEVELOPMENT_EMAIL_CONSOLE='true';
 // Google Sheets connection.
 // Connections (Google Sheets, Shopify): saved keys, or Codespaces secrets with the same names.
 const enabled={};
 for(const [provider,file] of [['GOOGLE_SHEETS','google-sheets.json'],['SHOPIFY','shopify.json']]){
  let clientId=process.env[`DASHBOARD_CONNECTOR_${provider}_CLIENT_ID`],clientSecret=process.env[`DASHBOARD_CONNECTOR_${provider}_CLIENT_SECRET`];
  const saved=path.join(root,'.local/development',file);
  if(existsSync(saved)){const info=lstatSync(saved);if(!info.isFile()||(info.mode&0o077))throw Error(`.local/development/${file} must be private (chmod 600).`);({clientId,clientSecret}=JSON.parse(readFileSync(saved,'utf8')));}
  if(clientId&&clientSecret){Object.assign(env,{DASHBOARD_DATA_CONNECTORS_ENABLED:'true',[`DASHBOARD_CONNECTOR_${provider}_CLIENT_ID`]:clientId,[`DASHBOARD_CONNECTOR_${provider}_CLIENT_SECRET`]:clientSecret});enabled[provider]=true;}
 }
 // Production build (stable, fast pages). The web process runs on 3003; port 3002 is the website's upstream entry.
 console.log('Building Averidi Dashboard (first build takes a few minutes)...');
 // Next.js can stop the first build after printing a one-time notice; one automatic retry continues it.
 const build=()=>spawnSync(process.execPath,['node_modules/next/dist/bin/next','build'],{cwd:root,env:{...env,NODE_ENV:'production'},stdio:'inherit'}).status===0;
 if(!build()&&!build())throw Error('The build failed. See the messages above.');
 const webEnv={...env,NODE_ENV:'production'};
 for(const args of [['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3003'],['--import','tsx','src/worker/service.ts']]){
  const child=spawn(process.execPath,args,{cwd:root,env:webEnv,detached:true,stdio:'inherit'});children.push(child);
  child.once('exit',()=>{if(!stopping){console.error('A process stopped unexpectedly; shutting down.');process.exitCode=1;stop();}});
 }
 // Dashboard upstream entry on port 3002: private HTTP in both environments.
 // TLS terminates at the website's public edge; the website proxies to this loopback listener.
 const forward=(req,res)=>{const headers={...req.headers};
  // Codespaces forwarding rewrites Origin to loopback but keeps Referer; restore the website origin for same-site requests.
  if(codespaces&&['http://localhost:3000','https://localhost:3000'].includes(headers.origin??'')&&String(headers.referer??'').startsWith(origin+'/'))headers.origin=origin;
  const p=http.request({host:'127.0.0.1',port:3003,path:req.url,method:req.method,headers},r=>{res.writeHead(r.statusCode??502,r.headers);r.pipe(res);});p.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end('Averidi is starting. Refresh in a few seconds.');});req.pipe(p);};
 const server=http.createServer(forward);
 server.on('upgrade',(req,socket,head)=>{const u=net.connect(3003,'127.0.0.1',()=>{u.write(`${req.method} ${req.url} HTTP/1.1\r\n`+Object.entries(req.headers).map(([k,v])=>`${k}: ${v}`).join('\r\n')+'\r\n\r\n');u.write(head);socket.pipe(u).pipe(socket);});u.on('error',()=>socket.destroy());socket.on('error',()=>u.destroy());});
 server.listen(3002,codespaces?'0.0.0.0':'127.0.0.1');
 console.log(`\n  Website entry: ${origin}/dashboard`);
 console.log(`  Averidi Dashboard signup: ${origin}/dashboard/app/signup`);
 console.log(`  Averidi Dashboard sign-in: ${origin}/dashboard/app/login`);
 console.log(`  Browser app: ${origin}/dashboard/app/`);
 console.log(`  Email: ${env.DASHBOARD_DEVELOPMENT_EMAIL_CONSOLE?'verification links are printed here in the terminal (to send real emails, configure RESEND_API_KEY and EMAIL_FROM)':'sent through Resend from '+env.EMAIL_FROM}`);
 if(emailNote)console.log(`  ${emailNote}`);
 const callback=origin+'/dashboard/app/api/connectors/callback';
 console.log(`  Google Sheets: ${enabled.GOOGLE_SHEETS?'enabled':'off (run npm run averidi:google-sheets to enable)'}`);
 console.log(`  Shopify: ${enabled.SHOPIFY?'enabled':'off (run npm run averidi:shopify to enable)'}`);
 console.log(`  Redirect URL to register in Google Cloud and Shopify: ${callback}`);
 console.log('  Press Ctrl+C to stop.\n');
}catch(error){console.error(error.message);stop();process.exitCode=1;}
