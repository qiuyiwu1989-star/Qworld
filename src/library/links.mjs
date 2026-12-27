import {readFileSync, lstatSync, constants, openSync, fstatSync, closeSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {checkedAt, selections} from './links-reviewed.mjs'

export const defaultLinks = new URL('../../local/library-links.json',import.meta.url)
const reviewed = new Map(selections.map(entry=>[entry.id,entry]))
const fields = ['id','pageTitle','catalogTitle','preview','previewLabel','date','dateLabel','detailUrl','verified','checkedAt','notes']
const limit=256 * 1024

// Pin exactly the reviewed public fields, independently of object key order.
// Rebuilding cannot silently approve different text or a different destination.
function workProof(work,card) {
  const data = [card.id,card.kind,card.url,card.date,card.summary,...fields.map(field=>work[field])]
  return createHash('sha256').update(JSON.stringify(data)).digest('base64url')
}
function validated(work,card) {
  const entry=reviewed.get(card?.id)
  if (!entry || !work || work.id!==entry.id || work.verified!==true || work.checkedAt!==checkedAt
    || work.detailUrl!=='https://qiuyiwu.com'+entry.path || ![work.pageTitle,work.catalogTitle].includes(card.title)
    || Object.keys(work).length!==fields.length || !fields.every(k=>Object.hasOwn(work,k))
    || !fields.slice(0,8).every(k=>typeof work[k]==='string')
    || !Array.isArray(work.notes) || work.notes.some(note=>typeof note!=='string')
    || workProof(work,card)!==entry.proof) return null
  return Object.freeze({...work,notes:Object.freeze([...work.notes])})
}
export function workIndex(index) {
  if (index?.version!==1 || index.checkedAt!==checkedAt || !Array.isArray(index.works) ||
    index.works.length>reviewed.size) return ()=>null
  const workById=new Map()
  for (const work of index.works) {
    if (!reviewed.has(work?.id)) continue
    workById.set(work.id,workById.has(work.id)?null:work)
  }
  return card=>validated(workById.get(card?.id),card)
}
// The optional file is chosen by application startup or offline tests, never a
// user-supplied request path. Missing or invalid data keeps the base card usable.
export function readWorkLinks(file=defaultLinks) {
  try {
    if (!lstatSync(file).isFile()) return ()=>null
    const fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
    try {
      const info=fstatSync(fd)
      if (!info.isFile() || info.nlink!==1 || info.size>limit) return ()=>null
      return workIndex(JSON.parse(readFileSync(fd,'utf8')))
    } finally { closeSync(fd) }
  } catch { return ()=>null }
}
