import {Ray,Vector3} from 'three'

const directions=[
  new Vector3(1,.37271,.59119).normalize(),
  new Vector3(-.29119,1,.64703).normalize(),
  new Vector3(.28371,-.51907,1).normalize()
]
const epsilon=1e-7

// Probe the generated triangles rather than operand bounds or Boolean metadata.
export function meshProbe(mesh){
  const geometry=mesh.geometry,position=geometry.attributes.position,index=geometry.index
  const vertices=Array.from({length:position.count},(_,i)=>new Vector3().fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld))
  const faces=index?Uint32Array.from(index.array):Uint32Array.from({length:vertices.length},(_,i)=>i)
  const hit=new Vector3()

  function hits(origin,direction,maxDistance=Infinity){
    const ray=new Ray(origin,direction),distances=[]
    for(let i=0;i<faces.length;i+=3){
      if(ray.intersectTriangle(vertices[faces[i]],vertices[faces[i+1]],vertices[faces[i+2]],false,hit)){
        const distance=hit.distanceTo(origin)
        if(distance<=maxDistance+epsilon)distances.push(distance)
      }
    }
    return distances.sort((a,b)=>a-b).filter((distance,i,all)=>i===0||distance-all[i-1]>epsilon)
  }

  function classify(origin){
    let votes=0
    for(const direction of directions){
      const intersections=hits(origin,direction)
      if(intersections[0]<=epsilon)return 'boundary'
      votes+=intersections.length%2
    }
    return votes>=2?'inside':'outside'
  }

  return {
    solid(point){
      const classification=classify(new Vector3(...point))
      return {pass:classification==='inside',classification,point}
    },
    clearance(start,end,radius){
      const from=new Vector3(...start),to=new Vector3(...end)
      const direction=new Vector3().subVectors(to,from),distance=direction.length()
      direction.divideScalar(distance)
      const u=new Vector3().crossVectors(direction,Math.abs(direction.y)<.8?new Vector3(0,1,0):new Vector3(1,0,0)).normalize()
      const v=new Vector3().crossVectors(direction,u)
      const samples=radius>0?9:1
      for(let sample=0;sample<samples;sample++){
        const origin=from.clone()
        if(sample){
          const angle=(sample-1)*Math.PI/4
          origin.addScaledVector(u,radius*Math.cos(angle)).addScaledVector(v,radius*Math.sin(angle))
        }
        const crossings=hits(origin,direction,distance)
        if(crossings.length)return {pass:false,sample,samples,firstBlockedAtM:crossings[0],reason:'surface crossing'}
        const classification=classify(origin)
        if(classification!=='outside')return {pass:false,sample,samples,firstBlockedAtM:0,reason:classification}
      }
      return {pass:true,samples}
    }
  }
}
