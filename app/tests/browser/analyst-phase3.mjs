import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdtemp,readFile,writeFile,rm,mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root=process.cwd(),temp=await mkdtemp(path.join(tmpdir(),'analyst-phase3-browser-'));
const entry=`import React from 'react';import{createRoot}from'react-dom/client';import Overview from '${root}/app/account/analyst/overview/page.tsx';import '${root}/app/globals.css';createRoot(document.getElementById('root')!).render(<Overview/>);`;
await writeFile(path.join(temp,'entry.tsx'),entry);
await build({entryPoints:[path.join(temp,'entry.tsx')],outfile:path.join(temp,'app.js'),bundle:true,jsx:'automatic',nodePaths:[path.join(root,'node_modules')],alias:{'@':root},define:{'process.env.NODE_ENV':'"test"'}});
const server=createServer(async(req,res)=>{try{const file=req.url==='/app.js'?'app.js':req.url==='/app.css'?'app.css':null;res.setHeader('Content-Type',file?.endsWith('.js')?'text/javascript':file?'text/css':'text/html');res.end(file?await readFile(path.join(temp,file)):'<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><div id="root"></div><script src="/app.js"></script></html>')}catch{res.statusCode=500;res.end('Fixture server failed')}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
 const page=await browser.newPage({acceptDownloads:true}),errors=[];page.on('pageerror',error=>errors.push(error.message));
 let loadFails=true,downloadFails=true,savedTarget;
 const fixture={coverage:{totalMetrics:34,selectedMetrics:20,unavailableMetrics:1},anomalies:[],cards:[{metricId:'margin',datasetName:'Café 日本 '+ 'long-label-'.repeat(25),name:'Margin',format:'PERCENT',current:.2,previous:.1,change:100,currentPeriod:'2025-02',goal:{target:.25},notes:['Prepared monthly records only.'],points:[{value:.1},{value:.2}]}]};
 await page.route('**/api/analyst/overview',route=>{if(route.request().method()==='POST'){savedTarget=route.request().postDataJSON().target;fixture.cards[0].goal.target=savedTarget;return route.fulfill({contentType:'application/json',body:'{"ok":true}'})}return route.fulfill({status:loadFails?502:200,contentType:'application/json',body:JSON.stringify(loadFails?{error:'Overview temporarily unavailable.'}:fixture)})});
 await page.route('**/api/analyst/report',async route=>{if(downloadFails){await new Promise(resolve=>setTimeout(resolve,150));return route.fulfill({status:502,contentType:'application/json',body:JSON.stringify({error:'Report temporarily unavailable.'})})}return route.fulfill({contentType:'application/pdf',body:Buffer.from('%PDF-1.4\nfixture\n')})});
 await page.route('**/api/analyst/export',route=>route.fulfill({contentType:'text/csv; charset=utf-8',body:'Dataset,Metric\r\nTest,Margin\r\n'}));
 const url='http://127.0.0.1:'+server.address().port;
 await page.goto(url);await page.getByRole('alert').filter({hasText:'Overview temporarily unavailable.'}).waitFor();loadFails=false;await page.getByRole('button',{name:'Retry'}).click();await page.getByText('20%',{exact:true}).waitFor();assert.ok(await page.getByText(/Target: 25%/).count());assert.ok(await page.getByText(/PDF reports include up to 30/).count());await page.getByRole('button',{name:'Update target'}).click();const target=page.getByLabel('Business target (%)');assert.equal(await target.inputValue(),'25');await target.fill('30');await page.getByRole('button',{name:'Save target'}).click();await page.getByText(/Target: 30%/).waitFor();assert.equal(savedTarget,.3);
 await page.getByRole('button',{name:'Download business report'}).click();await page.getByRole('button',{name:'Preparing PDF…'}).waitFor();assert.equal(await page.getByRole('button',{name:'Export verified CSV'}).isDisabled(),true);await page.getByRole('alert').filter({hasText:'Report temporarily unavailable.'}).waitFor();assert.equal(await page.getByRole('button',{name:'Download business report'}).isEnabled(),true);
 downloadFails=false;let download=page.waitForEvent('download');await page.getByRole('button',{name:'Download business report'}).click();assert.equal((await download).suggestedFilename(),'averidi-analyst-business-report.pdf');
 download=page.waitForEvent('download');await page.getByRole('button',{name:'Export verified CSV'}).click();assert.equal((await download).suggestedFilename(),'averidi-analyst-business-summary.csv');
 for(const width of [375,768,1440]){await page.setViewportSize({width,height:1000});await page.evaluate(()=>window.scrollTo(0,0));const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth);assert.equal(overflow,false,'Viewport overflow at '+width);if(process.env.ANALYST_PHASE3_QA_DIR){await mkdir(process.env.ANALYST_PHASE3_QA_DIR,{recursive:true});await page.screenshot({path:process.env.ANALYST_PHASE3_QA_DIR+'/overview-'+width+'.png',fullPage:true})}}
 assert.deepEqual(errors,[]);console.log('PASS: overview retry, percentage/target display, coverage disclosure, download failure/recovery, CSV/PDF filenames, and no viewport overflow at 375/768/1440px.');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));await rm(temp,{recursive:true,force:true})}
