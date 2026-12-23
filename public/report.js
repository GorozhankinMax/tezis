const valueOf = field => typeof field === 'string' ? field : field?.value

// Older results used plain owner, deadline and condition strings.
export function reportSections(data) {
  const sections = [
    {title:'Резюме встречи', rows:[{text:data.summary}]},
    {title:'Задачи', empty:'На встрече задачи не обсуждались.', rows:data.tasks.map(task => {
      const owner = Array.isArray(task.owners) ? task.owners.map(valueOf).filter(Boolean).join(', ') : task.owner
      const deadline = valueOf(task.deadline)
      const condition = valueOf(task.condition)
      return {
        text:task.title,
        details:[owner && 'Кто выполняет — '+owner,deadline && 'Срок — '+deadline,
          condition && 'Условие — '+condition,task.details && 'Детали — '+task.details].filter(Boolean)
      }
    })}
  ]
  for (const [field,title,empty] of [
    ['decisions','Принятые решения','Отдельные решения не зафиксированы.'],
    ['openQuestions','Открытые вопросы','Открытых вопросов не зафиксировано.']
  ]) {
    if (Array.isArray(data[field])) {
      sections.push({title,empty,rows:data[field].map(item => ({text:typeof item === 'string' ? item : item.text}))})
    }
  }
  return sections
}

export function formatReport(data) {
  const sections = reportSections(data).map(({title,rows,empty},index) => {
    const body = rows.map(row => [
      (index ? '• ' : '')+row.text,
      ...(row.details ?? [])
    ].join('\n')).join('\n\n')
    return title+'\n'+(body || empty)
  })
  return sections.join('\n\n')
}
