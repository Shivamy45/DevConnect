export function skillRows(skills){
 return skills.map(({skill,level,weight})=>({key:skill.publicId,id:skill.publicId,name:skill.name,level,weight}))
}
export function resolveRows(rows,weighted=false){
 const ids=rows.map(r=>r.id)
 if(ids.some(id=>!id)||new Set(ids).size!==ids.length)throw new Error("Select a different catalog skill for each row.")
 return rows.map(row=>({skill:row.id,level:row.level,...weighted&&{weight:row.weight}}))
}
