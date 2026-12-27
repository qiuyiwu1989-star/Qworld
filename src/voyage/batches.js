import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// A rotor, a gear and a boat each move in their own local coordinate system.
// Keep the independently animated sails and flags out of those batches.
function combine(parent,parts,material,alpha){
  parent.updateWorldMatrix(true,true)
  const local=parent.matrixWorld.clone().invert()
  const geometries=parts.map(m=>{
    const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone()
    g.applyMatrix4(new T.Matrix4().multiplyMatrices(local,m.matrixWorld))
    const stride=alpha?4:3
    const colors=new Float32Array(g.attributes.position.count*stride)
    for(let i=0;i<colors.length;i+=stride){
      m.material.color.toArray(colors,i)
      if(alpha)colors[i+3]=m.material.opacity
    }
    g.setAttribute('color',new T.BufferAttribute(colors,stride))
    m.removeFromParent()
    return g
  })
  const combined=new T.Mesh(mergeGeometries(geometries),material)
  parent.add(combined)
  for(const g of geometries)g.dispose()
  return combined
}
export function rigid(parent){
  const parts=[]
  parent.traverse(m=>{
    if(!m.isMesh||m.userData.moves||m.material.side!==T.FrontSide)return
    if(m.material.isMeshStandardMaterial&&!m.material.transparent&&!m.material.map)parts.push(m)
  })
  combine(parent,parts,new T.MeshStandardMaterial({vertexColors:true,roughness:.84}),false)
}

// All contact shadows are textured quads. Encode their individual tints and
// opacity per vertex, leaving the other alpha elements (e.g. light beams) alone.
export function shadows(scene){
  const groups=new Map()
  scene.traverse(m=>{
    const mat=m.material
    if(!m.isMesh||!mat.isMeshBasicMaterial||!mat.map||!mat.transparent||mat.opacity>=1)return
    if(m.geometry.type!=='PlaneGeometry')return
    if(!groups.has(mat.map))groups.set(mat.map,[])
    groups.get(mat.map).push(m)
  })
  for(const [map,parts] of groups){
    const mat=new T.MeshBasicMaterial({map,vertexColors:true,transparent:true,depthWrite:false})
    combine(scene,parts,mat,true)
    for(const m of parts)m.material.dispose()
  }
}
