export function logServerError(context:string,error:unknown){
  if(process.env.NODE_ENV!=="development")return;
  if(error instanceof Error){
    console.error(`[${context}]`,{
      name:error.name,
      message:error.message,
      stack:error.stack,
    });
    return;
  }
  console.error(`[${context}]`,{errorType:typeof error});
}
