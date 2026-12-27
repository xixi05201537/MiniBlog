import {deflateRawSync,crc32} from 'node:zlib'
export function zip(files){
 const local=[],central=[]
 let offset=0
 for(const [file,raw] of files){
  const name=Buffer.from(file),data=deflateRawSync(raw)
  const head=Buffer.alloc(30)
  head.writeUInt32LE(0x04034b50)
  head.writeUInt16LE(20,4);head.writeUInt16LE(8,8);head.writeUInt16LE(33,12)
  head.writeUInt32LE(crc32(raw),14);head.writeUInt32LE(data.length,18)
  head.writeUInt32LE(raw.length,22);head.writeUInt16LE(name.length,26)
  local.push(head,name,data)
  const index=Buffer.alloc(46)
  index.writeUInt32LE(0x02014b50)
  index.writeUInt16LE(20,4)
  head.copy(index,6,4);index.writeUInt32LE(offset,42)
  central.push(index,name)
  offset+=head.length+name.length+data.length
 }
 const end=Buffer.alloc(22)
 end.writeUInt32LE(0x06054b50)
 end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10)
 const directory=Buffer.concat(central)
 end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16)
 return Buffer.concat([...local,directory,end])
}
