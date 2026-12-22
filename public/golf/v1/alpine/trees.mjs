export const pineNames=['Windswept','Silver-Fir','Young-Pine']
const file=key=>new URL(key,import.meta.url).href
// Loader for the six uncompressed Alpine GLBs. Pass your project's THREE namespace.
// The two meshes share a root at ground level. World scale defaults to metres.
export async function loadAlpineTree(THREE, name, {
  far = false, metresPerUnit = 1, scale = 1
} = {}) {
  if (!pineNames.includes(name)) throw new Error('Unknown Alpine tree')
  if (!(metresPerUnit > 0 && scale > 0)) throw new Error('Tree scale must be positive')
  const url = file('assets/' + name + (far ? '-Far' : '') + '.glb')
  const response = await fetch(url)
  if (!response.ok) throw new Error('Could not load ' + url)
  return decodePine(THREE,name,await response.arrayBuffer(),scale/metresPerUnit)
}

export function decodePine(THREE,name,bytes,scale=1) {
  const header = new DataView(bytes)
  if (header.getUint32(0, true) !== 0x46546c67) throw new Error('Expected GLB')
  const length = header.getUint32(12, true)
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, length)))
  function attribute(index) {
    const a = gltf.accessors[index]
    const v = gltf.bufferViews[a.bufferView]
    const ArrayType = a.componentType === 5126 ? Float32Array : Uint16Array
    const data = new ArrayType(bytes, 28 + length + v.byteOffset, v.byteLength / ArrayType.BYTES_PER_ELEMENT)
    return new THREE.BufferAttribute(data, a.type === 'VEC3' ? 3 : 4, !!a.normalized)
  }
  const root = new THREE.Group()
  root.name = name
  root.scale.setScalar(scale)
  for (const mesh of gltf.meshes) {
    const geometry = new THREE.BufferGeometry()
    const a = mesh.primitives[0].attributes
    geometry.setAttribute('position', attribute(a.POSITION))
    geometry.setAttribute('normal', attribute(a.NORMAL))
    geometry.setAttribute('color', attribute(a.COLOR_0))
    geometry.computeBoundingSphere()
    const material = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.96, metalness:0})
    const obj = new THREE.Mesh(geometry, material)
    obj.name = mesh.name
    obj.castShadow = obj.receiveShadow = true
    root.add(obj)
  }
  return root
}
