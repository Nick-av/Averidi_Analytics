import { randomUUID } from "node:crypto";
import { AnalystInputError } from "./input-error";

export function analystFailure(error:unknown,operation:string,stage:string){
 if(error instanceof AnalystInputError)return {status:422,body:{error:error.message,code:"ANALYST_INPUT"}};
 const reference=randomUUID();
 // Never log questions, rows, credentials, provider responses or exception messages.
 const name=error instanceof Error?error.name:"UnknownError";
 const category=name.startsWith("Prisma")?"DATABASE":name==="TimeoutError"||name==="AbortError"?"TIMEOUT":name==="SyntaxError"?"INVALID_DATA":name==="TypeError"?"RUNTIME":"INTERNAL";
 console.error("Averidi Analyst operation failed.",{reference,operation,stage,category});
 return {status:502,body:{error:"Averidi Analyst could not complete this request. Please try again. Reference: "+reference,code:"ANALYST_"+category,reference}};
}
