import {problem} from './diagnostics.js'

const blockCommands=new Set(['repeat','def','group','if','mesh','brushes','rig','skin','clip','correct','blob','terrain','place','act','hull'])
const pattern=/\s+|\/\/.*|#[0-9a-fA-F]{6}|"(?:[^"\\]|\\.)*"|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?(?:mm|cm|ml|cl|m|l|deg)?(?![a-zA-Z0-9_])|[a-zA-Z][a-zA-Z0-9_]*|==|!=|<=|>=|[+\-*/%=<>(){},.\[\]?:]/y

// Turn source text into nested rows of tokens. `errors` receives problems that affect one line only.
export function lex(text,errors,file){
 if(typeof text!=='string'||text.length>250000)problem({file},'SOURCE','Invalid source or source over 250000 characters','Pass Vormo source text.')
 const root=[],blocks=[root],open=[]
 const attempt=run=>{
  try{return run()}catch(error){
   if(!error.report)throw error
   errors.add(error.report)
  }
 }
 for(const [i,line] of text.split(/\r?\n/).entries()){
  const tokens=[]
  let bad=false
  for(let pos=0;pos<line.length;){
   pattern.lastIndex=pos
   const hit=pattern.exec(line)
   if(!hit){
    const number=/^[\d.]+[a-zA-Z]\w*/.exec(line.slice(pos)),where={line:i+1,col:pos+1,file}
    if(!bad)attempt(()=>number?
     problem(where,'TOKEN','Unknown unit in '+number[0],'Use mm, cm, m, deg, ml, cl or l directly after a number.'):
     problem(where,'TOKEN','Unexpected character '+JSON.stringify(line[pos]),'Use simple names, #rrggbb colors and // comments.'))
    bad=true;pos+=number?number[0].length:1
    continue
   }
   const v=hit[0]
   if(v.startsWith('//'))break
   if(v.trim())tokens.push({v,line:i+1,col:pos+1,...(file?{file}:{})})
   pos=pattern.lastIndex
  }
  if(!tokens.length)continue
  const t=tokens[0],last=tokens.at(-1)
  function openBlock(row){
   if(last.v!=='{')problem(t,'BLOCK','Missing {','End the header with { and put } on a separate line.')
   if(blocks.length>=15)problem(t,'LIMIT','Too many nested blocks','Use at most 14 nested blocks.')
   row.tokens.pop();row.body=[];open.push({token:t,row});blocks.push(row.body)
  }
  // } else { and } else if condition { continue the preceding if.
  function openElse(owner,rest){
   if(owner?.tokens[0].v!=='if'||owner.otherwise)problem(t,'BLOCK','else without a matching if','Put } else { directly after the body of an if block.')
   const chained=rest[1]?.v==='if',row={tokens:chained?rest.slice(1):rest}
   if(!chained&&rest.length!==2)problem(t,'BLOCK','Unexpected text after else','Use } else { or } else if condition {.')
   owner.otherwise=row
   openBlock(row)
  }
  if(t.v==='}'){
   if(blocks.length===1)problem(t,'BLOCK','Unexpected }','Remove it or add the block header it belongs to.')
   blocks.pop()
   const closed=open.pop()
   if(tokens.length===1)continue
   if(tokens[1].v!=='else')problem(t,'BLOCK','Unexpected text after }','Close each block on a separate line.')
   openElse(closed.row,tokens.slice(1));continue
  }
  if(t.v==='else'){
   let owner=blocks.at(-1).at(-1)
   while(owner?.otherwise)owner=owner.otherwise
   openElse(owner,tokens);continue
  }
  if(tokens.length>200000){attempt(()=>problem(t,'LIMIT','Statement too long','Use fewer profile points.'));bad=true}
  const row={tokens,...(bad?{bad:true}:{})}
  blocks.at(-1).push(row)
  if(blockCommands.has(t.v)||t.v==='sculpt'&&last.v==='{')openBlock(row)
  else if(last.v==='{')problem(t,'BLOCK',t.v+' does not take a block','Blocks belong to '+[...blockCommands].join(', ')+' and sculpt.')
 }
 if(open.length)problem(open.at(-1).token,'BLOCK','Unclosed block','Add a matching } on its own line.')
 return root
}

// Splice included files into the top level. `read` returns {id, text} for a path, or null.
export function loadRows(text,errors,read){
 const loaded=new Set()
 function load(source,file,depth){
  const rows=[]
  for(const row of lex(source,errors,file)){
   if(row.tokens[0].v!=='include'){rows.push(row);continue}
   const [head,path,extra]=row.tokens
   if(row.bad)continue
   try{
    if(!path?.v.startsWith('"')||extra)problem(head,'INCLUDE','Expected one quoted path','Write include "parts/bolt.vo3" or include "std/fasteners".')
    const name=JSON.parse(path.v)
    if(depth>=8||loaded.size>=64)problem(path,'LIMIT','Too many included files','Use at most 64 files nested 8 deep.')
    const found=read?.(name,file)
    if(!found)problem(path,'INCLUDE','Cannot find '+name,'Check the path relative to this file. Built-in libraries start with std/.')
    // Repeated includes of one file share its definitions.
    if(loaded.has(found.id))continue
    loaded.add(found.id)
    rows.push(...load(found.text,found.id,depth+1))
   }catch(error){
    if(!error.report)throw error
    errors.add(error.report)
   }
  }
  return rows
 }
 return load(text,undefined,0)
}
