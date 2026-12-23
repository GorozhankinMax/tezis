import Ajv from 'ajv'

const string = {type:'string',minLength:1}
const described = (schema,description) => ({...schema,description})
const array = items => ({type:'array',items})
const nullable = schema => ({anyOf:[schema,{type:'null'}]})
const object = properties => ({
  type:'object',properties,required:Object.keys(properties),additionalProperties:false
})

export const meetingSchema = object({
  summary:described(string,'Краткое резюме существенных обсуждений и итогов.'),
  tasks:array(object({
    title:described(string,'Конкретное согласованное действие с существенными уточнениями.'),
    owners:described(array(string),'Имена всех названных исполнителей. Пустой массив, если имена не установлены.'),
    deadline:nullable(described(string,'Полный названный срок, включая предлог, время и уточнения.')),
    condition:nullable(described(string,'Условие выполнения поручения.')),
    details:nullable(described(string,'Получатели, количественные показатели, ограничения и прочие существенные детали.'))
  })),
  decisions:described(array(string),'Утверждённые решения, включая отмену или пересмотр предыдущих решений.'),
  openQuestions:described(array(string),'Вопросы из встречи, которые остались открытыми.')
})

export const validateMeeting = new Ajv().compile(meetingSchema)
