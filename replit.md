# Show Up — Booking Application

## Overview
Show Up is a mobile booking application built with Expo Router (React Native) and an Express backend.

## Architecture

### Frontend (Expo Router)
- File-based routing with `app/` directory
- Two user roles: **Customer** and **Merchant**
- Auth state determines which tab layout is shown

### Routing Structure
```
app/
  _layout.tsx          # Root with fonts, providers, auth redirect
  index.tsx            # Redirects based on auth (customer/merchant/login)
  (auth)/              # Auth flow (modal presentation)
    welcome.tsx        # Landing/onboarding
    login.tsx          # Sign in
    register.tsx       # Register with role selection
    subscribe.tsx      # Merchant subscription (159 CZK/month)
  (customer)/          # Customer tab layout
    index.tsx          # Discover merchants (browse + search)
    bookings.tsx       # My upcoming & past bookings
    profile.tsx        # Customer profile + logout
  (merchant)/          # Merchant tab layout
    index.tsx          # Dashboard with stats
    services.tsx       # Manage services (add/edit/delete)
    bookings.tsx       # Incoming bookings (confirm/cancel/complete)
    profile.tsx        # Business profile + settings
  merchant/[id].tsx    # Public merchant detail (customer view)
  booking/[merchantId].tsx  # 3-step booking flow (date/time/confirm)
```

### State Management
- **AuthContext** (`contexts/AuthContext.tsx`): User authentication, login/register/logout
- **DataContext** (`contexts/DataContext.tsx`): Merchants, services, bookings, notifications

### Data Storage
- All data stored with AsyncStorage (local persistence)
- Keys: `showup_users`, `showup_current_user`, `showup_merchants`, `showup_services`, `showup_bookings`

### Notifications
- expo-notifications used for local push notifications
- Customers receive a reminder 2 hours before their appointment

## Design System
- **Font**: Poppins (400, 500, 600, 700)
- **Colors**: Warm background (#F8F7F4), coral accent (#FF5C35), deep navy primary (#1A1829)
- **Theme**: Premium booking marketplace aesthetic

## Tech Stack
- React Native + Expo SDK 54
- Expo Router v4 (file-based routing)
- @tanstack/react-query (server state)
- AsyncStorage (local persistence)
- expo-notifications (local scheduling)
- expo-linear-gradient, expo-haptics, expo-blur
- @expo-google-fonts/poppins
- Express.js backend (port 5000)

## User Roles

### Customer (Free)
- Browse and search merchants
- View merchant profiles and services
- Book services with 3-step flow (date, time, confirm)
- View upcoming and past bookings
- Automatic 2-hour pre-appointment notification

### Merchant (159 CZK/month)
- Business profile management (name, description, contact, category)
- Service management (add/edit/delete with name, price, duration)
- Deposit requirement toggle
- Booking management (confirm/cancel/complete)
- Dashboard with stats (services, pending, confirmed, revenue)

## Workflows
- **Start Backend**: `npm run server:dev` (port 5000)
- **Start Frontend**: `npm run expo:dev` (port 8081)
