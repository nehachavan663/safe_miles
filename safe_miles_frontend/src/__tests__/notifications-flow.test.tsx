import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import App from '../App'
import { testUser } from '../test/fixtures'
import type { AppNotification } from '../types'

const notificationMocks = vi.hoisted(() => ({
  fetchNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
}))

const authMocks = vi.hoisted(() => ({
  fetchCurrentUser: vi.fn(),
  loginAccount: vi.fn(),
  registerAccount: vi.fn(),
  logoutAccount: vi.fn(),
  updateCurrentUser: vi.fn(),
}))

vi.mock('../services/notifications', () => notificationMocks)
vi.mock('../services/auth', () => authMocks)

const unread: AppNotification = {
  id: 'n1',
  type: 'join_request_received',
  title: 'New join request',
  message: 'A passenger requested your ride.',
  reference_id: 'r1',
  is_read: false,
  created_at: '2026-11-29T10:00:00Z',
}

const secondUnread: AppNotification = {
  ...unread,
  id: 'n2',
  title: 'Request approved',
  message: 'Your ride request was approved.',
}

const read: AppNotification = { ...unread, id: 'n3', is_read: true }

describe('notification centre', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authMocks.fetchCurrentUser.mockResolvedValue(testUser)
    authMocks.loginAccount.mockResolvedValue(testUser)
    authMocks.registerAccount.mockResolvedValue(testUser)
    authMocks.logoutAccount.mockResolvedValue(undefined)
    authMocks.updateCurrentUser.mockResolvedValue(testUser)
    notificationMocks.fetchNotifications
      .mockResolvedValueOnce([unread, secondUnread, read])
      .mockResolvedValue([
        { ...unread, is_read: true },
        { ...secondUnread, is_read: true },
        read,
      ])
    notificationMocks.markNotificationRead.mockResolvedValue({
      ...unread,
      is_read: true,
    })
    notificationMocks.markAllNotificationsRead.mockResolvedValue([])
    window.history.pushState({}, '', '/notifications')
  })

  it('marks one notification and then all remaining notifications as read', async () => {
    const user = userEvent.setup()
    render(<App />)

    expect(
      await screen.findByRole('heading', { name: /your notifications/i }),
    ).toBeInTheDocument()
    expect(await screen.findByText('2 unread updates.')).toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: 'Mark as read' })[0])
    await waitFor(() =>
      expect(notificationMocks.markNotificationRead).toHaveBeenCalledWith('n1'),
    )
    expect(await screen.findByText('1 unread update.')).toBeInTheDocument()
    expect(
      screen.getAllByRole('button', { name: 'Mark as read' }),
    ).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: /mark all as read/i }))
    await waitFor(() =>
      expect(notificationMocks.markAllNotificationsRead).toHaveBeenCalledTimes(
        1,
      ),
    )
    await waitFor(() =>
      expect(screen.getByText('You are all caught up.')).toBeInTheDocument(),
    )
  })
})
