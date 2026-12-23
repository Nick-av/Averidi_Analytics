import { BRAND } from "@/lib/brand";

export const INDEXNOW_KEY = "00ed6b2a9c81fcd5c843ea5ad1f82ea1";
const endpoint = "https://api.indexnow.org/indexnow";

export type IndexNowResult={ok:boolean;status:number|null;submitted:number;error?:string};

export async function submitIndexNow(paths: string[]):Promise<IndexNowResult> {
  const urls = [...new Set(paths)]
    .map((path) => path.startsWith("http") ? path : BRAND.siteUrl + (path.startsWith("/") ? path : "/" + path))
    .filter((url) => url.startsWith(BRAND.siteUrl + "/") || url === BRAND.siteUrl);
  if (!urls.length) return {ok:true,status:null,submitted:0};
  try {
    const response=await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: new URL(BRAND.siteUrl).host,
        key: INDEXNOW_KEY,
        keyLocation: BRAND.siteUrl + "/" + INDEXNOW_KEY + ".txt",
        urlList: urls,
      }),
    });
    if(!response.ok)console.warn("IndexNow submission failed",{status:response.status,submitted:urls.length});
    return {ok:response.ok,status:response.status,submitted:urls.length,...(!response.ok?{error:"IndexNow returned HTTP "+response.status}:{})};
  } catch (error) {
    const message=error instanceof Error?error.message:"IndexNow request failed";
    console.warn("IndexNow submission failed",{error:message,submitted:urls.length});
    return {ok:false,status:null,submitted:urls.length,error:message};
  }
}
