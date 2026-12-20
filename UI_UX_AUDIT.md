# Baseline inspection
Playwright captured 14 states in evidence/before with an in-memory database. See landing, register, overview, settings, questions, publish, members, student, exam, results, studio, review, library and exercise PNGs. Each has 390, 768 and 1440 px views in light and dark. Width checks at eight sizes found no page-level overflow. They do not assess density or clipping inside controls.

Score scale: 1 inaccessible, 5 functional with repeated friction, 8 coherent and tested, 10 independently validated. Priority follows disruption of core tasks.

|Area and baseline score|Observed problem and impact|Priority|Acceptance|
|---|---|---|---|
|Identity and onboarding 5|Returning-user form doubles as homepage. Students must infer which workspace to create.|High|Separate public overview, role entry and sign-in|
|Navigation and spacing 5|Tablet header breaks onto two rows, navigation onto two more, before account details.|High|Compact header, distinct menu and keyboard search|
|Dashboard hierarchy 4|An empty institute begins with zero counts and an instruction without a direct action.|High|Route to next action with current workspace context|
|Assessment authoring 5|Linear form puts publication settings and selection in one list.|Medium|Separate audience and questions with visible selection count|
|Exam and recovery 5|No item navigator, answer summary or review marks. Timer survives reload.|High|Move between items, flag and recover while preserving timing|
|Coding and study 5|Plain textarea lacks line position and panel controls. Long exercise lists have no pagination.|High|Resizable editor, keyboard saving, searchable paged catalog|
|Feedback and access 5|Generic form errors, small click targets, limited status feedback.|High|Inline account errors, visible focus, status text and mobile retest|
|Reporting and administration 6|Results, session list, grade form and member actions are usable but long lists have little hierarchy.|Medium|Filter records and preserve export, audit and revocation|
|Performance 6|Small native modules, but full state reload on navigation. No measured Web Vitals baseline.|Medium|Record browser timings on synthetic loads and avoid extra network dependencies|
