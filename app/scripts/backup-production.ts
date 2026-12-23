import { createProductionBackup } from "../lib/backup";
import { db } from "../lib/db/prisma";
async function main(){if(process.env.NODE_ENV!=="production")throw new Error("Production backup must run with NODE_ENV=production.");const result=await createProductionBackup();console.log(JSON.stringify({ok:true,directory:result.directory,createdAt:result.manifest.createdAt,uploadFiles:result.manifest.uploads.length},null,2))}
main().catch(error=>{console.error(error instanceof Error?error.message:error);process.exitCode=1}).finally(()=>db.$disconnect());
