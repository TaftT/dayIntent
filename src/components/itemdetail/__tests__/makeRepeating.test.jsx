// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import * as repo from '../../../data/index.js'
import { useEntityStore } from '../../../store/useEntityStore.js'
import { ItemDetailModal } from '../ItemDetailModal.jsx'

describe('[item editor] turning on Repeats for a timed item', () => {
  it('keeps its time instead of making the series all day', async () => {
    const store = useEntityStore.getState()
    const item = await store.createItem({ title: 'Gym', durationMinutes: 60 })
    await store.scheduleItemOnDate(item.id, '2099-03-10', { time: '17:30', isAllDay: false })
    await useEntityStore.getState().refreshAllInstances()
    const [instance] = await repo.getInstancesForItem(item.id)

    render(
      <MemoryRouter>
        <ItemDetailModal itemId={item.id} instanceId={instance.id} date="2099-03-10" time="17:30" />
      </MemoryRouter>
    )
    const more = screen.queryByRole('button', { name: /More options/ })
    if (more) fireEvent.click(more)
    fireEvent.click(screen.getByRole('button', { name: 'Repeats' }))
    fireEvent.click(screen.getAllByRole('button', { name: /^Save/ })[0])

    await waitFor(async () => expect((await repo.getItem(item.id)).recurrence).toBeTruthy())
    expect((await repo.getItem(item.id)).recurrence.time).toBe('17:30')
    await waitFor(async () => {
      const days = await repo.getInstancesForItem(item.id)
      expect(days.length).toBeGreaterThan(0)
      expect(days.every((d) => d.time === '17:30' && !d.isAllDay)).toBe(true)
    })
  })
})
