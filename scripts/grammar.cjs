// Writes the highlighting for editors from the words that the compiler knows.
const fs=require('node:fs'),path=require('node:path')
const root=path.join(__dirname,'..'),{words}=require(path.join(root,'dist/vormo.cjs'))
const any=list=>[...new Set(list)].sort((a,b)=>b.length-a.length||(a<b?-1:1)).join('|')
const grammar={$schema:'https://raw.githubusercontent.com/martinring/tmlanguage/master/tmlanguage.json',name:'Vormo',scopeName:'source.vormo',patterns:[
 {name:'comment.line.double-slash.vormo',match:'//.*$'},{name:'string.quoted.double.vormo',begin:'"',end:'"',patterns:[{name:'constant.character.escape.vormo',match:'\\\\.'}]},
 {match:'^\\s*(param|let|fn|def|mat|use|curve|profile|section)\\s+([A-Za-z]\\w*)',captures:{1:{name:'keyword.declaration.vormo'},2:{name:'entity.name.vormo'}}},
 {match:'^\\s*('+any(words.control)+')\\b',captures:{1:{name:'keyword.control.vormo'}}},
 {match:'^\\s*(check|assert|allow)\\s+(\\w+)?',captures:{1:{name:'keyword.other.check.vormo'},2:{name:'support.function.check.vormo'}}},
 {match:'^\\s*('+any(words.commands)+')\\b(?:\\s+([A-Za-z]\\w*))?',captures:{1:{name:'support.function.vormo'},2:{name:'entity.name.vormo'}}},
 {name:'constant.other.color.vormo',match:'#[0-9A-Fa-f]{6}\\b'},{name:'constant.numeric.vormo',match:'(?<![\\w.])(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?(mm|cm|m|deg)?\\b'},
 {name:'support.constant.material.vormo',match:'\\b('+any([...words.finishes,...words.patterns])+')\\b'},{name:'support.function.math.vormo',match:'\\b('+any(words.functions)+')(?=\\s*\\()'},
 {name:'keyword.other.clause.vormo',match:'\\b('+any(['at','on','under','left','right','front','behind','center','floor','turn','offset','gap','round','smooth','corner','facing','raise','mirror','detail','from','to','along','near','inside','and','or','not','in'])+')\\b'},
 {name:'keyword.operator.vormo',match:'==|!=|<=|>=|[-+*/%<>=?:]'}
]}
fs.writeFileSync(path.join(root,'editors/vscode/syntaxes/vormo.tmLanguage.json'),JSON.stringify(grammar,null,1)+'\n');console.log(words.commands.length+' commands')
