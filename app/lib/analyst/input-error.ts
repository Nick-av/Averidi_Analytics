// Only explicit business/data limitations may be shown to the customer.
// Unexpected database, filesystem and model exceptions remain private.
export class AnalystInputError extends Error {
 constructor(message:string){super(message);this.name="AnalystInputError";}
}
