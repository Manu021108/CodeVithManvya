export function isPlatformAdmin(me){
 return !!me.verified && !!process.env.PLATFORM_ADMIN_EMAIL &&
  me.email===process.env.PLATFORM_ADMIN_EMAIL.trim().toLowerCase()
}

export function directory(all){
 return all(`SELECT g.id,g.name,g.kind,p.name AS parent,
  (SELECT count(*) FROM member WHERE o=g.id AND role='Student' AND suspended=0) AS students,
  (SELECT count(*) FROM exams WHERE o=g.id) AS exams,
  (SELECT count(*) FROM challenges WHERE o=g.id) AS challenges,
  (SELECT count(submitted) FROM solutions JOIN challenges ON task=id WHERE o=g.id) AS submitted,
  (SELECT count(*) FROM member m WHERE m.o=g.id AND m.role='Student' AND m.suspended=0 AND (
   EXISTS(SELECT 1 FROM practice WHERE o=m.o AND u=m.u AND updated>=?) OR
   EXISTS(SELECT 1 FROM solutions JOIN challenges ON task=id WHERE o=m.o AND student=m.u AND saved>=?) OR
   EXISTS(SELECT 1 FROM audit WHERE o=m.o AND u=m.u AND stamp>=? AND event IN ('Started assessment','Submitted assessment'))
  )) AS active,
  (SELECT count(*) FROM member WHERE o=g.id AND role IN ('Administrator','Trainer') AND suspended=0) AS staff
  FROM org g LEFT JOIN org p ON g.parent=p.id
  WHERE g.kind IN ('Institute','Tutor','Batch') ORDER BY g.id DESC`,...Array(3).fill(Date.now()-604800000))
}

export function engagement(all,o){
 return all(`SELECT m.u,email,m.suspended,
  (SELECT count(*) FROM practice WHERE o=m.o AND u=m.u) AS problems,
  (SELECT count(submitted) FROM solutions JOIN challenges ON task=id WHERE o=m.o AND student=m.u) AS submissions,
  (SELECT count(score) FROM attempts JOIN exams ON e=id WHERE o=m.o AND u=m.u) AS completed,
  (SELECT CAST(round(avg(100.0*score/json_array_length(ids)),1) AS DOUBLE PRECISION)
   FROM attempts JOIN exams ON e=id WHERE o=m.o AND u=m.u) AS average,
  (SELECT max(updated) FROM practice WHERE o=m.o AND u=m.u) AS practiced,
  (SELECT max(saved) FROM solutions JOIN challenges ON task=id WHERE o=m.o AND student=m.u) AS coded,
  (SELECT max(stamp) FROM audit WHERE o=m.o AND u=m.u AND event IN ('Started assessment','Submitted assessment')) AS assessed
  FROM member m JOIN users ON users.id=m.u WHERE m.o=? AND m.role='Student' ORDER BY email`,o)
   .map(({practiced,coded,assessed,...row})=>({...row,last:Math.max(practiced||0,coded||0,assessed||0)}))
}
