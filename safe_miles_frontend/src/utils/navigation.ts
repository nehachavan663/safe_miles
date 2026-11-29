import type { ComponentType, SVGProps } from 'react'

import {
  BellIcon,
  DashboardIcon,
  InboxIcon,
  PlusCircleIcon,
  RouteIcon,
  SettingsIcon,
  ShieldIcon,
  UserIcon,
  UsersIcon,
} from '../components/Icons'

export type IconComponent = ComponentType<SVGProps<SVGSVGElement>>

export interface DashboardNavItem {
  label: string
  icon: IconComponent
  to?: string
  available: boolean
  end?: boolean
}

export const dashboardNavigation: DashboardNavItem[] = [
  {
    label: 'Dashboard',
    to: '/dashboard',
    icon: DashboardIcon,
    available: true,
  },
  {
    label: 'My Profile',
    to: '/profile',
    icon: UserIcon,
    available: true,
  },
  {
    label: 'Find a Ride',
    to: '/rides',
    icon: RouteIcon,
    available: true,
    end: true,
  },
  {
    label: 'Offer a Ride',
    to: '/rides/offer',
    icon: PlusCircleIcon,
    available: true,
  },
  {
    label: 'Ride Requests',
    to: '/rides/requests',
    icon: InboxIcon,
    available: true,
  },
  {
    label: 'Trusted Contacts',
    icon: UsersIcon,
    available: false,
  },
  {
    label: 'Notifications',
    icon: BellIcon,
    available: false,
  },
  {
    label: 'Safety & Emergency',
    icon: ShieldIcon,
    available: false,
  },
  {
    label: 'Settings',
    icon: SettingsIcon,
    available: false,
  },
]
