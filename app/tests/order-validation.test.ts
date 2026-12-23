import test from "node:test";
import assert from "node:assert/strict";
import {orderSchema} from "../lib/orders/validation";
import {orderTotals,resolveServiceSelections} from "../lib/orders/selections";

const base={name:"Test Customer",email:"customer@example.com",phone:"+1 202 555 0147",projectInfo:"I want to understand my monthly sales performance.",questionnaires:{}};

test("accepts a multi-service order with a deadline preference",()=>{
 const result=orderSchema.safeParse({...base,selections:[{serviceSlug:"data-business-check"},{serviceSlug:"predictive-modeling"}],deadlinePreference:"FLEXIBLE"});
 assert.equal(result.success,true);
});

test("requires at least one service selection",()=>{
 assert.equal(orderSchema.safeParse({...base,selections:[]}).success,false);
});

test("requires a date for a specific deadline",()=>{
 assert.equal(orderSchema.safeParse({...base,selections:[{serviceSlug:"data-business-check"}],deadlinePreference:"SPECIFIC"}).success,false);
});

test("rejects invalid email",()=>{
 assert.equal(orderSchema.safeParse({...base,email:"not-an-email",selections:[{serviceSlug:"data-business-check"}]}).success,false);
});

test("rejects missing project information",()=>{
 assert.equal(orderSchema.safeParse({...base,projectInfo:"short",selections:[{serviceSlug:"data-business-check"}]}).success,false);
});

test("accepts bounded service options",()=>{
 const result=orderSchema.safeParse({...base,selections:[{serviceSlug:"dashboards-reporting",serviceOption:"Business Dashboard"}]});
 assert.equal(result.success,true);
});

test("rejects an oversized service option",()=>{
 const result=orderSchema.safeParse({...base,selections:[{serviceSlug:"dashboards-reporting",serviceOption:"x".repeat(101)}]});
 assert.equal(result.success,false);
});

test("server resolves canonical prices and separates recurring work",()=>{
 const items=resolveServiceSelections([
  {serviceSlug:"data-cleaning-exploration",serviceOption:"Data Cleaning"},
  {serviceSlug:"business-performance-analysis",serviceOption:"Sales Analysis"},
  {serviceSlug:"dashboards-reporting",serviceOption:"Business Dashboard"},
  {serviceSlug:"monthly-analytics"},
 ]);
 assert.deepEqual(orderTotals(items),{oneTime:997,recurringMonthly:399});
});

test("individual service options allow separate purchases and reject exact duplicates",()=>{
 const items=resolveServiceSelections([
  {serviceSlug:"business-performance-analysis",serviceOption:"KPI Analysis"},
  {serviceSlug:"business-performance-analysis",serviceOption:"Sales Analysis"},
 ]);
 assert.deepEqual(orderTotals(items),{oneTime:548,recurringMonthly:0});
 assert.throws(()=>resolveServiceSelections([
  {serviceSlug:"business-performance-analysis",serviceOption:"Sales Analysis"},
  {serviceSlug:"business-performance-analysis",serviceOption:"Sales Analysis"},
 ]));
 assert.throws(()=>resolveServiceSelections([{serviceSlug:"dashboards-reporting",serviceOption:"Made Up"}]));
 assert.throws(()=>resolveServiceSelections([{serviceSlug:"predictive-modeling"},{serviceSlug:"predictive-modeling"}]));
});
test("order schema rejects duplicate identical selections while allowing different options",()=>{
 assert.equal(orderSchema.safeParse({...base,selections:[
  {serviceSlug:"business-performance-analysis",serviceOption:"KPI Analysis"},
  {serviceSlug:"business-performance-analysis",serviceOption:"Sales Analysis"},
 ]}).success,true);
 assert.equal(orderSchema.safeParse({...base,selections:[
  {serviceSlug:"business-performance-analysis",serviceOption:"Sales Analysis"},
  {serviceSlug:"business-performance-analysis",serviceOption:"Sales Analysis"},
 ]}).success,false);
});


test("requires a customer phone number",()=>{
 const result=orderSchema.safeParse({...base,phone:"",selections:[{serviceSlug:"data-business-check"}]});
 assert.equal(result.success,false);
});

test("accepts bounded optional account credentials for API-level new-customer checks",()=>{
 const result=orderSchema.safeParse({...base,password:"secure-password",confirmPassword:"secure-password",selections:[{serviceSlug:"data-business-check"}]});
 assert.equal(result.success,true);
});
