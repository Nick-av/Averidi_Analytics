import { mkdir,writeFile } from "fs/promises";
import path from "path";

type Check={status:"PASS"|"FAIL";evidence:string;verifiedAt:string};
const base=(process.env.PHASE4_BASE_URL??"").replace(/\/$/,"");
if(!base)throw new Error("PHASE4_BASE_URL is required.");
const parsed=new URL(base);if(parsed.protocol!=="https:")throw new Error("PHASE4_BASE_URL must use HTTPS.");
const checks:Record<string,Check>={};
function record(id:string,ok:boolean,evidence:string){checks[id]={status:ok?"PASS":"FAIL",evidence,verifiedAt:new Date().toISOString()}}
async function request(pathname:string,init?:RequestInit){try{return await fetch(base+pathname,{...init,redirect:"manual",signal:AbortSignal.timeout(15000)})}catch(error){throw new Error(pathname+": "+(error instanceof Error?error.message:"request failed"))}}
async function main(){
  const live=await request("/api/health/live");record("health.live",live.status===200,"HTTP "+live.status+" from /api/health/live.");
  const ready=await request("/api/health/ready");const readyBody=await ready.text();record("health.ready",ready.status===200&&/"ok"\s*:\s*true/.test(readyBody),"HTTP "+ready.status+" from /api/health/ready.");
  const home=await request("/");const h=(name:string)=>home.headers.get(name)??"";
  record("security.hsts",home.status===200&&h("strict-transport-security").includes("max-age="),"Homepage HTTP "+home.status+"; HSTS="+h("strict-transport-security"));
  record("security.frame",h("x-frame-options")==="DENY","X-Frame-Options="+h("x-frame-options"));
  record("security.nosniff",h("x-content-type-options")==="nosniff","X-Content-Type-Options="+h("x-content-type-options"));
  record("security.referrer",h("referrer-policy")==="strict-origin-when-cross-origin","Referrer-Policy="+h("referrer-policy"));
  record("security.permissions",h("permissions-policy").includes("camera=()")&&h("permissions-policy").includes("microphone=()"),"Permissions-Policy="+h("permissions-policy"));
  const robots=await request("/robots.txt"),robotsText=await robots.text();record("seo.robots",robots.status===200&&robotsText.includes("Disallow: /account")&&robotsText.includes("Disallow: /api"),"robots.txt HTTP "+robots.status+" and private paths "+(robotsText.includes("Disallow: /account")?"present":"missing")+".");
  const sitemap=await request("/sitemap.xml"),sitemapText=await sitemap.text();record("seo.sitemap",sitemap.status===200&&sitemapText.includes("https://www.averidi.com"),"sitemap.xml HTTP "+sitemap.status+"; canonical host "+(sitemapText.includes("https://www.averidi.com")?"present":"missing")+".");
  for(const name of ["monthly","retention","analyst"]){const response=await request("/api/cron/"+name,{method:"POST"});record("cron."+name+".unauthorized",response.status===401,"Unauthenticated "+name+" cron returned HTTP "+response.status+".")}
  for(const pathname of ["/api/analyst","/api/analyst/advanced"]){const response=await request(pathname);record("auth."+pathname.replaceAll("/","_"),response.status===401,"Unauthenticated "+pathname+" returned HTTP "+response.status+".")}
  const report={version:1,baseUrl:base,ranAt:new Date().toISOString(),checks,ok:Object.values(checks).every(x=>x.status==="PASS")};
  const output=path.resolve(process.env.PHASE4_SMOKE_OUTPUT||"artifacts/phase4-public-smoke.json");await mkdir(path.dirname(output),{recursive:true});await writeFile(output,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));if(!report.ok)process.exitCode=1;
}
main().catch(error=>{console.error(error instanceof Error?error.message:error);process.exitCode=1});
