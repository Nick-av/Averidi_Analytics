const base=(process.env.SEO_AUDIT_URL||process.env.NEXT_PUBLIC_URL||"").replace(/\/$/,"");
if(!base)throw new Error("Set SEO_AUDIT_URL or NEXT_PUBLIC_URL.");
const expected=["/","/services","/services/averidi-analyst","/about","/methodology","/editorial-standards","/portfolio","/insights"];
const failures:string[]=[];const checks:Array<{check:string;ok:boolean;detail:string}>=[];
function check(name:string,ok:boolean,failureDetail:string){const detail=ok?"PASS":failureDetail;checks.push({check:name,ok,detail});if(!ok)failures.push(name+": "+failureDetail)}
async function get(path:string){return fetch(base+path,{redirect:"manual"})}
async function main(){
 const home=await get("/");const html=await home.text();
 check("homepage status",home.status===200,"HTTP "+home.status);
 const homeCache=home.headers.get("cache-control")||"";
 check("homepage bounded shared cache",/(?:^|,\s*)s-maxage=3600(?:,|$)/i.test(homeCache),"Cache-Control is "+(homeCache||"missing"));
 check("homepage avoids year-long shared cache",!/(?:^|,\s*)s-maxage=31536000(?:,|$)/i.test(homeCache),"Cache-Control is "+(homeCache||"missing"));
 check("canonical host",new URL(base).hostname==="www.averidi.com","audit host is "+new URL(base).hostname);
 check("Google verification hook",!process.env.GOOGLE_SITE_VERIFICATION||html.includes(process.env.GOOGLE_SITE_VERIFICATION),"configured token not rendered");
 check("Bing verification hook",!process.env.BING_SITE_VERIFICATION||html.includes(process.env.BING_SITE_VERIFICATION),"configured token not rendered");
 const robots=await get("/robots.txt");const robotsText=await robots.text();
 check("robots status",robots.status===200,"HTTP "+robots.status);
 check("robots sitemap",robotsText.includes(base+"/sitemap.xml"),"canonical sitemap missing");
 check("private account crawl block",robotsText.includes("Disallow: /account"),"/account not disallowed");
 const sitemap=await get("/sitemap.xml");const sitemapText=await sitemap.text();
 check("sitemap status",sitemap.status===200,"HTTP "+sitemap.status);
 for(const path of expected){
  check("sitemap "+path,sitemapText.includes(path==="/"?base+"</loc>":base+path),path+" missing");
  const res=await get(path);const body=await res.text();
  check("public "+path,res.status===200,"HTTP "+res.status);
  if(path!=="/")check("canonical "+path,body.includes('rel="canonical"')&&body.includes(base+path),"canonical missing or incorrect");
 }
 const key="7d4a9f31c8e24612b53a70e9f1c46d28";const keyRes=await get("/"+key+".txt");const keyText=(await keyRes.text()).trim();
 check("IndexNow key",keyRes.status===200&&keyText===key,"key file unavailable or mismatched");
 console.log(JSON.stringify({base,checkedAt:new Date().toISOString(),checks},null,2));
 if(failures.length){console.error("SEO production audit failed:\n- "+failures.join("\n- "));process.exitCode=1}
}
main().catch(error=>{console.error(error instanceof Error?error.message:error);process.exitCode=1});
export {};
