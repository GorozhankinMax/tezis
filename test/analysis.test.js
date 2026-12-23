import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze} from '../analysis.js'
import {sample} from '../public/sample.js'
import {formatReport} from '../public/report.js'

const groq = {GROQ_API_KEY:'fake'}
const mock = data => Response.json({choices:[{message:{content:JSON.stringify(data)}}]})
const empty = {summary:'Обсудили отчёт',tasks:[],decisions:[],openQuestions:[]}

test('Пустой и слишком длинный текст не уходит к модели',async()=>{
  for (const text of ['  \n',null,42,'я'.repeat(20001)]) {
    await assert.rejects(analyze(text,groq,assert.fail),{status:typeof text === 'string' && text.length > 20000 ? 413 : 400})
  }
})
test('Без ключа доступен только помеченный пример',async()=>{
  const data = await analyze(sample,{})
  assert.equal(data.demo,true)
  assert.equal(data.tasks.length,2)
  assert.ok(data.tasks.every(task=>!task.deadline))
  await assert.rejects(analyze('Другой текст',{}),{status:503})
})
test('Четыре раздела и все данные задачи проходят в отчёт без второго запроса',async()=>{
  const meeting = {
    summary:'Обсудили рассылку.',
    tasks:[{title:'Отправить приглашения',owners:['Анна','Олег'],deadline:'до 15:00',
      condition:'Если оплату подтвердят',details:'12 приглашений'}],
    decisions:['Начать в пятницу.'],
    openQuestions:['Уточнить бюджет.']
  }
  let calls = 0
  const result = await analyze(sample,groq,()=>{
    calls++
    return mock(meeting)
  })
  assert.equal(calls,1)
  assert.deepEqual(result,meeting)
  const report = formatReport(result)
  for (const value of ['Анна, Олег','до 15:00','Если оплату подтвердят','12 приглашений',
    'Принятые решения','Начать в пятницу','Открытые вопросы','Уточнить бюджет']) {
    assert.ok(report.includes(value),value)
  }
})

test('Лишнее поле отклоняется, один повтор исправляет формат',async()=>{
  let calls = 0
  const result = await analyze(sample,groq,()=>mock(++calls === 1 ? {...empty,unexpected:true} : empty))
  assert.equal(calls,2)
  assert.deepEqual(result,empty)
})

test('Оба провайдера получают расшифровку и возвращают пустой список',async()=>{
  for (const [env,host,model] of [[groq,'api.groq.com','openai/gpt-oss-120b'],[{OPENROUTER_API_KEY:'fake'},'openrouter.ai','deepseek/deepseek-v4.1-flash']]) {
    const data = await analyze(sample,env,async(url,options)=>{
      const body = JSON.parse(options.body)
      assert.equal(new URL(url).hostname,host)
      assert.equal(options.headers.Authorization,'Bearer fake')
      assert.equal(body.model,model)
      assert.equal(body.messages[1].content,sample)
      assert.equal(body.response_format.type,host === 'api.groq.com' ? 'json_schema' : 'json_object')
      if (host === 'api.groq.com') {
        assert.equal(body.response_format.json_schema.strict,true)
        assert.equal(body.reasoning_effort,'low')
      } else assert.equal(body.reasoning_effort,undefined)
      return mock(empty)
    })
    assert.deepEqual(data.tasks,[])
    assert.ok(!data.demo)
  }
})

test('Для Groq можно поставить medium, неизвестное значение отклоняется до запроса',async()=>{
  await analyze(sample,{...groq,GROQ_REASONING_EFFORT:'medium'},async(_,options)=>{
    assert.equal(JSON.parse(options.body).reasoning_effort,'medium')
    return mock(empty)
  })
  await assert.rejects(analyze(sample,{...groq,GROQ_REASONING_EFFORT:'invalid'},assert.fail),{status:503})
})
test('Ошибки модели и лимитов не раскрывают тело ответа',async()=>{
  let calls = 0
  await assert.rejects(analyze(sample,groq,()=>{
    calls++
    return mock({tasks:[{}]})
  }),{status:502})
  assert.equal(calls,2)
  await assert.rejects(analyze(sample,groq,()=>new Response('private',{status:429})),/Лимит запросов/)
})

test('Старое представление задач можно копировать',()=>{
  const report = formatReport({summary:'Обсудили выпуск',tasks:[{title:'Проверить форму',owner:'Анна',deadline:'до среды'}]})
  assert.match(report,/Анна/)
  assert.match(report,/до среды/)
})
test('Два ключа исключают случайный выбор платной модели',async()=>{
  await assert.rejects(analyze(sample,{...groq,OPENROUTER_API_KEY:'fake'},assert.fail),{status:503})
})

