// A problem in the source, with a stable code, position and repair hint.
export class Diagnostic extends Error{
 constructor(code,line,column,message,hint,details={}){
  super(message);this.report={ok:false,code,line,column,message,hint,...details}
 }
}
// A statement that cannot run because something it depends on already failed. It adds no message of its own.
export class Skipped extends Error{}

export function problem(token,code,message,hint,details){
 throw new Diagnostic(code,token?.line||1,token?.col||1,message,hint,{...(token?.file?{file:token.file}:{}),...details})
}

const maxErrors=25
// Collects every independent problem of one compilation.
export function makeErrorList(){
 const list=[],seen=new Map()
 let skipped=0
 return {
  get size(){return list.length},
  get skipped(){return skipped},
  skip(){skipped++},
  add(report){
   const key=[report.file,report.line,report.code,report.message.replace(/_\d+\b/g,'_#')].join('|'),known=seen.get(key)
   // The same line can fail in every pass of a repeat. Report it once.
   if(known){known.occurrences=(known.occurrences||1)+1;return}
   seen.set(key,report);list.push(report)
  },
  // The first problem keeps the flat shape that older tools read. `errors` holds all of them.
  report(){
   const sorted=list.map((report,i)=>[report,i]).sort(([a,i],[b,j])=>(a.file?1:0)-(b.file?1:0)||a.line-b.line||i-j).map(([report])=>report)
   const errors=sorted.slice(0,maxErrors).map(({ok,...rest})=>rest)
   return {...sorted[0],errorCount:sorted.length,...(skipped?{skippedStatements:skipped}:{}),errors}
  }
 }
}
