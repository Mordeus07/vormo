// Marks the errors and warnings of `vormo check` in the editor, and shows the page of `vormo build --page` beside it.
const vscode=require('vscode'),{execFile}=require('node:child_process'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')

// The command may carry arguments of its own, such as node "C:/tools/vormo.cjs".
const words=text=>[...text.matchAll(/"([^"]*)"|(\S+)/g)].map(m=>m[1]??m[2])
// npm installs a .cmd file on Windows, which only a shell can start. File names must never reach a shell, so the program
// behind it is started directly.
function locate([command,...own]){
 if(process.platform!=='win32'||command==='node'||/\.exe$/i.test(command))return [command,own]
 for(const folder of (process.env.PATH||'').split(path.delimiter)){const script=path.join(folder,'node_modules',command,'dist',command+'.cjs');if(fs.existsSync(path.join(folder,command+'.cmd'))&&fs.existsSync(script))return ['node',[script,...own]]}
 return [command,own]
}
function run(document,args){
 const [command,own]=locate(words(vscode.workspace.getConfiguration('vormo',document.uri).get('command')||'vormo'))
 return new Promise(done=>execFile(command,[...own,...args],{cwd:path.dirname(document.fileName),maxBuffer:1<<28,windowsHide:true},(error,out,err)=>{
  if(error?.code==='ENOENT')return done({missing:true})
  try{done(JSON.parse(out||err))}catch{done({message:(err||String(error)).slice(0,400)})}
 }))
}
exports.activate=context=>{
 const marks=vscode.languages.createDiagnosticCollection('vormo'),panels=new Map();let told=false
 const say=result=>{if(result.missing&&!told){told=true;vscode.window.showWarningMessage('The Vormo compiler was not found. Install it with npm install -g vormo, or set vormo.command.')}}
 const mark=async document=>{
  if(!vscode.workspace.isTrusted)return null
  if(document.languageId!=='vormo'||document.isUntitled)return null
  const result=await run(document,['check',document.fileName]);say(result);const list=[]
  for(const [items,level] of [[result.errors||[],vscode.DiagnosticSeverity.Error],[result.warnings||[],vscode.DiagnosticSeverity.Warning]])for(const item of items){
   if(item.file&&path.resolve(path.dirname(document.fileName),item.file)!==path.resolve(document.fileName))continue
   const line=Math.max(0,Math.min(document.lineCount-1,(item.line||1)-1)),text=document.lineAt(line),from=item.column?item.column-1:text.firstNonWhitespaceCharacterIndex,word=item.column&&document.getWordRangeAtPosition(new vscode.Position(line,Math.min(from,text.text.length)))
   const d=new vscode.Diagnostic(word||new vscode.Range(line,from,line,text.text.length),item.message+(item.hint?'\n'+item.hint:''),level);d.code=item.code;d.source='vormo';list.push(d)
  }
  marks.set(document.uri,list);return result
 }
 const show=async document=>{
  if(!vscode.workspace.isTrusted)return
  const folder=path.join(os.tmpdir(),'vormo-view'),name=path.parse(document.fileName).name;let panel=panels.get(document.fileName)
  if(!panel){panel=vscode.window.createWebviewPanel('vormo','Vormo: '+name,vscode.ViewColumn.Beside,{enableScripts:true,retainContextWhenHidden:true});panels.set(document.fileName,panel);panel.onDidDispose(()=>panels.delete(document.fileName))}
  panel.title='Vormo: '+name+' ...';const result=await run(document,['build',document.fileName,'--page','--quality=draft','--out='+folder]);say(result);panel.title='Vormo: '+name
  const page=(result.outputs||[]).find(file=>file.endsWith('.html'));if(page)panel.webview.html=fs.readFileSync(page,'utf8')
 }
 context.subscriptions.push(marks,
  vscode.workspace.onDidSaveTextDocument(async document=>{if(document.languageId!=='vormo'||!vscode.workspace.getConfiguration('vormo',document.uri).get('checkOnSave'))return;const result=await mark(document);if(result?.ok&&panels.has(document.fileName))show(document)}),
  vscode.workspace.onDidOpenTextDocument(mark),vscode.workspace.onDidCloseTextDocument(document=>marks.delete(document.uri)),
  vscode.commands.registerCommand('vormo.preview',async()=>{const document=vscode.window.activeTextEditor?.document;if(document?.languageId==='vormo'){await document.save();show(document)}}),
  vscode.commands.registerCommand('vormo.build',async()=>{const document=vscode.window.activeTextEditor?.document;if(document?.languageId!=='vormo')return;await document.save();const result=await run(document,['build',document.fileName,'--page']);say(result);vscode.window.showInformationMessage(result.ok===false||!result.outputs?'The model has errors.':'Written: '+result.outputs.map(file=>path.basename(file)).join(', '))}))
 vscode.workspace.textDocuments.forEach(mark)
}
exports.deactivate=()=>{}
