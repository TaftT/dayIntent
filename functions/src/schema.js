// The only reply shape the model may produce (Gemini structured output).
const S = { type: 'STRING' }
const N = { type: 'NUMBER' }

export const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    summary: S,
    schedule: {
      type: 'ARRAY',
      items: { type: 'OBJECT', properties: { id: S, date: S, time: S, durationMinutes: N, reason: S }, required: ['id', 'date', 'time'] },
    },
    move: {
      type: 'ARRAY',
      items: { type: 'OBJECT', properties: { id: S, date: S, time: S, reason: S }, required: ['id', 'date', 'time'] },
    },
    create: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { ref: S, title: S, minutes: { type: 'NUMBER', nullable: true }, notes: S, category: S, reason: S },
        required: ['ref', 'title'],
      },
    },
    order: {
      type: 'ARRAY',
      items: { type: 'OBJECT', properties: { id: S, reason: S }, required: ['id'] },
    },
    suggestions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { type: { type: 'STRING', enum: ['archive', 'duplicate', 'setDuration'] }, ids: { type: 'ARRAY', items: S }, minutes: N, reason: S },
        required: ['type', 'ids'],
      },
    },
    breakdown: {
      type: 'OBJECT',
      nullable: true,
      properties: {
        subtasks: {
          type: 'ARRAY',
          items: { type: 'OBJECT', properties: { title: S, minutes: { type: 'NUMBER', nullable: true }, reason: S }, required: ['title'] },
        },
        group: { type: 'OBJECT', nullable: true, properties: { id: S, name: S, reason: S } },
        related: { type: 'ARRAY', items: { type: 'OBJECT', properties: { id: S, reason: S }, required: ['id'] } },
      },
    },
  },
  required: ['summary'],
}
