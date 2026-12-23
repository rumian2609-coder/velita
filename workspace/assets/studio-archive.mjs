// Reads and writes the backup ZIP. Files are stored uncompressed, since PDFs and photos barely shrink.
// Reading also accepts compressed entries, because some computers unpack a ZIP and people pack it again.
const invalid=message=>Object.assign(Error(message),{code:'backup'})
const damaged=()=>invalid('This backup file is damaged or incomplete.')
const table=Uint32Array.from({length:256},(_,n)=>{
 for(let i=0;i<8;i++)n=n&1?n>>>1^0xedb88320:n>>>1
 return n
})
function crc32(bytes){
 let crc=-1
 for(const byte of bytes)crc=crc>>>8^table[(crc^byte)&255]
 return (crc^-1)>>>0
}
const limit=0xffffffff

// entries: [{name,blob}]. Files are read one at a time to keep memory use low.
async function writeArchive(entries,now=new Date()){
 const time=now.getHours()<<11|now.getMinutes()<<5|now.getSeconds()>>1
 const date=(now.getFullYear()-1980)<<9|(now.getMonth()+1)<<5|now.getDate()
 const parts=[],central=[]
 let offset=0,centralSize=0
 if(entries.length>65000)throw invalid('There are too many files for one backup.')
 for(const {name,blob} of entries){
  const label=new TextEncoder().encode(name),crc=crc32(new Uint8Array(await blob.arrayBuffer()))
  const header=(size,signature)=>{
   const view=new DataView(new ArrayBuffer(size))
   const at=size===46?6:4
   view.setUint32(0,signature,true)
   if(size===46)view.setUint16(4,20,true)
   view.setUint16(at,20,true)
   view.setUint16(at+2,0x800,true)
   view.setUint16(at+6,time,true)
   view.setUint16(at+8,date,true)
   view.setUint32(at+10,crc,true)
   view.setUint32(at+14,blob.size,true)
   view.setUint32(at+18,blob.size,true)
   view.setUint16(at+22,label.length,true)
   return view
  }
  const entry=header(46,0x02014b50)
  entry.setUint32(42,offset,true)
  parts.push(header(30,0x04034b50),label,blob)
  central.push(entry,label)
  offset+=30+label.length+blob.size
  centralSize+=46+label.length
  if(offset+centralSize>limit-100)throw invalid('The attached files are too large for one backup.')
 }
 const end=new DataView(new ArrayBuffer(22))
 end.setUint32(0,0x06054b50,true)
 end.setUint16(8,entries.length,true)
 end.setUint16(10,entries.length,true)
 end.setUint32(12,centralSize,true)
 end.setUint32(16,offset,true)
 return new Blob([...parts,...central,end],{type:'application/zip'})
}

async function isArchive(file){
 const bytes=new Uint8Array(await file.slice(0,4).arrayBuffer())
 return bytes[0]===0x50&&bytes[1]===0x4b
}
const view=async blob=>new DataView(await blob.arrayBuffer())
async function inflate(blob,size){
 const reader=blob.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
 const bytes=new Uint8Array(size)
 let used=0
 for(;;){
  const {done,value}=await reader.read()
  if(done)break
  if(used+value.length>size){reader.cancel().catch(()=>{});throw damaged()}
  bytes.set(value,used)
  used+=value.length
 }
 if(used!==size)throw damaged()
 return bytes
}
// Returns [{name,size,read}]. read(max) checks the size limit first and the checksum last.
async function openArchive(file){
 const tailStart=Math.max(0,file.size-65557),tail=await view(file.slice(tailStart))
 let at=tail.byteLength-22
 while(at>=0&&tail.getUint32(at,true)!==0x06054b50)at--
 if(at<0)throw damaged()
 const count=tail.getUint16(at+10,true),length=tail.getUint32(at+12,true),start=tail.getUint32(at+16,true)
 if(count===65535||start+length>tailStart+at)throw damaged()
 const list=await view(file.slice(start,start+length)),entries=[]
 for(let i=0,pos=0;i<count;i++){
  if(pos+46>length||list.getUint32(pos,true)!==0x02014b50)throw damaged()
  const flags=list.getUint16(pos+8,true),method=list.getUint16(pos+10,true),crc=list.getUint32(pos+16,true)
  const packed=list.getUint32(pos+20,true),size=list.getUint32(pos+24,true),nameLength=list.getUint16(pos+28,true),header=list.getUint32(pos+42,true)
  const next=pos+46+nameLength+list.getUint16(pos+30,true)+list.getUint16(pos+32,true)
  if(next>length)throw damaged()
  const name=new TextDecoder().decode(new Uint8Array(list.buffer,pos+46,nameLength))
  pos=next
  entries.push({name,size,async read(max){
   if(size>max||flags&1||method!==0&&method!==8)throw damaged()
   const local=await view(file.slice(header,header+30))
   if(local.byteLength!==30||local.getUint32(0,true)!==0x04034b50)throw damaged()
   const from=header+30+local.getUint16(26,true)+local.getUint16(28,true),body=file.slice(from,from+packed)
   if(body.size!==packed)throw damaged()
   let bytes
   try{bytes=method?await inflate(body,size):new Uint8Array(await body.arrayBuffer())}catch{throw damaged()}
   if(bytes.length!==size||crc32(bytes)!==crc)throw damaged()
   return bytes
  }})
 }
 return entries
}

export {writeArchive,openArchive,isArchive}
