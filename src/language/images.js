import {ImageError} from '../images.js'
import {JpegError} from '../jpeg.js'
import {decodeImage} from '../maps.js'
import {EnvironmentError,decodeHDR} from '../photo/environment.js'

// Read the file named by an image field and keep one copy per model.
export function readImage(s){
 const t=s.tok(),name=s.string('an image path'),{c}=s,found=c.options.readBytes?.(name,t.file)
 if(!found)s.fail('IMAGE','Cannot find '+name,'Put the PNG or JPG beside the source, or pass it in files when using MCP.',{},t)
 if(!c.images.has(found.id)){
  if(found.data.length>16*1024*1024||[...c.images.keys()].filter(name=>!name.startsWith('figure:')).length>=32)s.fail('LIMIT','Image budget exceeded','Use at most 32 images of up to 16 MB.',{},t)
  try{decodeImage(found.data)}catch(error){
   if(!(error instanceof ImageError||error instanceof JpegError))throw error
   s.fail('IMAGE',error.message+' in '+name,'Export the picture again as a plain 8-bit PNG or JPG.',{},t)
  }
  c.images.set(found.id,found.data)
 }
 return found.id
}

// An HDR picture of the surroundings, which lights the model.
export function readEnvironment(s){
 const t=s.tok(),name=s.string('an image path'),{c}=s,found=c.options.readBytes?.(name,t.file)
 if(!found)s.fail('IMAGE','Cannot find '+name,'Put the .hdr file beside the source, or pass it in files when using MCP.',{},t)
 if(found.data.length>64*1024*1024)s.fail('LIMIT','The environment image is too large','Use an HDR of up to 64 MB, such as 2048 by 1024 pixels.',{},t)
 try{decodeHDR(found.data)}catch(error){
  if(!(error instanceof EnvironmentError))throw error
  s.fail('IMAGE',error.message+' in '+name,'Use a Radiance .hdr file.',{},t)
 }
 c.images.set(found.id,found.data)
 return found.id
}
