import { readFile } from "node:fs/promises";
import path from "node:path";
import * as fontkit from "@cantoo/fontkit";
import type { PDFDocument,PDFFont,PDFPage,RGB } from "@cantoo/pdf-lib";

type Face={file:string;ranges:Array<[number,number]>};
async function faces(weight:400|700){
 const result:Face[]=[];
 // Font files are explicitly traced in next.config.ts; avoid tracing entire font packages.
 for(const root of [path.resolve(/* turbopackIgnore: true */ process.cwd(),"node_modules/@fontsource/noto-sans"),path.resolve(/* turbopackIgnore: true */ process.cwd(),"node_modules/@fontsource/noto-sans-jp")]){
  const css=await readFile(/* turbopackIgnore: true */ path.join(root,weight+".css"),"utf8");
  for(const match of css.matchAll(/@font-face\s*\{([^}]+)\}/g)){
   const file=match[1].match(/url\(\.\/([^)]*\.woff)\)/)?.[1],range=match[1].match(/unicode-range:\s*([^;]+)/)?.[1];
   if(!file||!range)continue;
   const ranges=range.split(",").map(item=>{const [start,end]=item.trim().replace(/^U\+/i,"").split("-");return [parseInt(start,16),parseInt(end??start,16)] as [number,number]});
   result.push({file:path.join(/* turbopackIgnore: true */ root,file),ranges});
  }
 }
 return result;
}
export async function createAnalystReportFonts(pdf:PDFDocument,text:string){
 pdf.registerFontkit(fontkit);
 const charFonts=new Map<string,PDFFont>(),loaded=new Map<string,PDFFont>(),unsupported=new Set<string>();
 for(const weight of [400,700] as const){
  const available=await faces(weight);
  for(const char of new Set([...text.normalize("NFC"),...Array.from({length:95},(_,i)=>String.fromCharCode(32+i))])){
   const code=char.codePointAt(0)!;if(code<32)continue;
   for(const face of available.filter(f=>f.ranges.some(([a,b])=>code>=a&&code<=b))){
    let font=loaded.get(face.file);if(!font){font=await pdf.embedFont(await readFile(/* turbopackIgnore: true */ face.file),{subset:true});loaded.set(face.file,font)}
    if(font.getCharacterSet().includes(code)){charFonts.set(weight+char,font);break;}
   }
   if(!charFonts.has(weight+char))unsupported.add("U+"+code.toString(16).toUpperCase());
  }
 }
 const runs=(value:string,bold=false)=>{
  const result:Array<{text:string;font:PDFFont}>=[];
  for(const char of value.normalize("NFC").replace(/[\t\r\n]/g," ")){
   const key=(bold?700:400)+char,font=charFonts.get(key),display=font?char:"[U+"+char.codePointAt(0)!.toString(16).toUpperCase()+"]";
   for(const piece of display){const selected=font??charFonts.get((bold?700:400)+piece)!;if(!selected)throw new Error("Report font lacks a required fallback glyph.");const last=result.at(-1);if(last?.font===selected)last.text+=piece;else result.push({text:piece,font:selected});}
  }
  return result;
 };
 const width=(value:string,size:number,bold=false)=>runs(value,bold).reduce((sum,r)=>sum+r.font.widthOfTextAtSize(r.text,size),0);
 const draw=(page:PDFPage,value:string,x:number,y:number,size:number,color:RGB,bold=false)=>{for(const run of runs(value,bold)){page.drawText(run.text,{x,y,size,font:run.font,color});x+=run.font.widthOfTextAtSize(run.text,size)}};
 return {width,draw,unsupported:[...unsupported].sort()};
}
export function wrapAnalystReportText(text:string,width:(text:string)=>number,maxWidth:number){
 const out:string[]=[],segmenter=new Intl.Segmenter(undefined,{granularity:"grapheme"});let line="";
 for(const word of text.replace(/\s+/gu," ").trim().split(" ").filter(Boolean)){
  const next=line?line+" "+word:word;
  if(width(next)<=maxWidth){line=next;continue}
  if(line){out.push(line);line=""}
  for(const {segment} of segmenter.segment(word)){if(line&&width(line+segment)>maxWidth){out.push(line);line=""}line+=segment}
 }
 if(line)out.push(line);return out.length?out:[""];
}
