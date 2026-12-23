import { NextResponse } from "next/server";
import { productionReadiness } from "@/lib/server-secrets";
import { runtimeReadiness } from "@/lib/runtime-readiness";

export async function GET(){
  const configuration=productionReadiness(),runtime=await runtimeReadiness();
  const ok=configuration.ready&&runtime.ready;
  return NextResponse.json(
    {ok,status:ok?"ready":"not-ready"},
    {status:ok?200:503,headers:{"Cache-Control":"no-store"}},
  );
}
