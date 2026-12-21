import type { ComponentType, SVGProps } from 'react'

import {
  AlertCircleIcon,
  BellIcon,
  DashboardIcon,
  InboxIcon,
  PlusCircleIcon,
  RouteIcon,
  SettingsIcon,
  ShieldIcon,
  StarIcon,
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
  adminOnly?: boolean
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
    to: '/trusted-contacts',
    icon: UsersIcon,
    available: true,
  },
  {
    label: 'Notifications',
    to: '/notifications',
    icon: BellIcon,
    available: true,
  },
  {
    label: 'Safety & Emergency',
    to: '/safety',
    icon: ShieldIcon,
    available: true,
  },
  {
    label: 'SOS Emergency',
    to: '/safety/sos',
    icon: AlertCircleIcon,
    available: true,
  },
  {
    label: 'Ratings',
    to: '/ratings',
    icon: StarIcon,
    available: true,
  },
  {
    label: 'Admin',
    to: '/admin',
    icon: ShieldIcon,
    available: true,
    adminOnly: true,
  },
  {
    label: 'Settings',
    to: '/settings',
    icon: SettingsIcon,
    available: true,
  },
]
