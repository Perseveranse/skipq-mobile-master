# Software Requirements Specification (SRS)

## 1. Document Overview

### 1.1 Project Name
SkipQ Booking System

### 1.2 Purpose
This document defines the functional and non-functional requirements for a role-based online seat booking system for commercial transport operations. The system allows passengers to book seats online, drivers to manage bookings, and super administrators to oversee operations, payments, and user activity.

### 1.3 Scope
The system will support:
- Passenger seat booking online
- Third-party payment integration
- Driver booking management
- Super admin oversight and financial administration
- A shared app interface with role-based access

### 1.4 Stakeholders
- Passengers
- Drivers
- Super Admin
- Business Owner / Operations Team

---

## 2. Product Vision

SkipQ is a digital seat-booking platform for commercial vehicles. Passengers no longer need to queue physically; they can reserve seats online, pay securely through a third-party payment gateway, and receive booking confirmation digitally.

Drivers will use a dedicated role-based dashboard to view bookings, confirm passenger attendance, and manage operations without needing access to passenger financial functions. Super admins will have broader access, including managing the system, viewing financial data, overseeing bookings, and controlling operational settings.

---

## 3. Business Goals

- Reduce physical queueing and waiting time for passengers
- Improve seat allocation and booking reliability
- Provide secure online payment processing
- Give drivers focused tools for booking management
- Allow super admins to manage operations, payments, and system configuration
- Support a scalable, role-based commercial transport platform

---

## 4. Users and Roles

### 4.1 Passenger
A passenger can:
- Register and sign in
- Search for available trips / buses
- View seat availability
- Book a seat online
- Pay using a third-party payment gateway
- View booking history
- Receive booking confirmation
- Cancel or request changes subject to policy

### 4.2 Driver
A driver can:
- Sign in to a driver dashboard
- View assigned or active bookings
- Confirm passenger boarding or booking status
- View passenger booking details
- Manage trip-related operations
- Access only booking-management functions, not payment administration

### 4.3 Super Admin
A super admin can:
- Access the full system
- Manage passengers, drivers, and bookings
- View financial reports and transaction activity
- Approve or manage operational settings
- Override or resolve booking issues
- Access both passenger and driver functionalities as required

---

## 5. Functional Requirements

### 5.1 Authentication and User Management
The system shall provide:
- User registration and login
- OTP or password-based authentication
- Role-based access control
- Secure session management
- Password reset and account recovery (if implemented)

### 5.2 Passenger Booking Flow
The system shall allow a passenger to:
- Create or sign in to an account
- Select a trip / bus / route
- View available seats
- Choose a seat
- Proceed to payment
- Complete booking
- Receive a confirmation message or receipt
- View booking details later

### 5.3 Payment Integration
The system shall support:
- Integration with a third-party payment provider
- Secure payment initiation
- Payment success and failure handling
- Payment confirmation status updates on the booking
- Refund or cancellation handling according to business rules

### 5.4 Driver Management
The system shall allow a driver to:
- View bookings assigned to their trip or bus
- See passenger names, booking IDs, seat numbers, and payment status
- Update booking status as needed
- Manage passenger check-in or boarding confirmation
- Access only booking operations, not financial admin tools

### 5.5 Super Admin Management
The system shall allow a super admin to:
- View all bookings and users
- Manage drivers and passengers
- Review payment transactions
- Access reports and analytics
- Manage system settings
- Resolve disputes or exceptions

### 5.6 Booking Rules
The system shall enforce:
- Seat availability checks before booking
- No double booking of the same seat
- Booking status tracking (pending, paid, confirmed, cancelled, completed)
- Booking confirmation after successful payment

### 5.7 Notifications
The system shall provide:
- Booking confirmation messages
- Payment success/failure notifications
- Reminder notifications (optional)
- Driver booking updates (optional)

### 5.8 Tracking and Location
The system shall not track vehicle movement in real time.
- No GPS tracking is required
- No live vehicle location monitoring is required
- The system is focused on booking and operational management only

---

## 6. Non-Functional Requirements

### 6.1 Security
- All user authentication must be secure
- Payment data must be handled through a trusted third-party provider
- Sensitive data must be stored securely
- Role-based permissions must be enforced

### 6.2 Reliability
- Booking transactions must be reliable and consistent
- The system must prevent seat overbooking
- The system should remain available during peak demand periods

### 6.3 Performance
- Booking flow should respond quickly
- Page/screens should load within acceptable time limits
- The system should handle multiple concurrent bookings

### 6.4 Usability
- The system should be intuitive for passengers, drivers, and admins
- The interface should be mobile-friendly and role-based

### 6.5 Maintainability
- The system should be modular and easy to extend
- Role-based logic and payment integration should be implemented in a reusable way

---

## 7. Assumptions and Constraints

- The system will use a third-party payment gateway
- Commercial vehicles are managed through seat-based bookings rather than live tracking
- Drivers will not have access to full financial management features
- Super admins will have elevated access to financial and operational data
- The initial version may not include full refund automation unless business rules are defined

---

## 8. Business Rules

- A passenger can only book an available seat
- Payment must be completed before a booking becomes confirmed
- A driver can manage only bookings related to their assigned trip or vehicle
- A super admin can manage all system records and financial data
- Bookings can be cancelled under defined conditions

---

## 9. Scope Exclusions

The system does not currently require:
- Real-time vehicle tracking
- Live GPS monitoring
- Driver location tracking
- Advanced fleet analytics beyond basic management

---

## 10. Acceptance Criteria

The system is considered complete when:
- Passengers can successfully book and pay for seats online
- Drivers can view and manage bookings via a driver dashboard
- Super admins can access system-wide management and financial views
- Role-based permissions prevent unauthorized access
- Seat overbooking is prevented
- Booking confirmation and payment result are clearly communicated

---

## 11. Recommended Next Implementation Steps

1. Define the user role model and access permissions
2. Implement passenger booking and payment flow
3. Create driver dashboard and booking management tools
4. Build super admin control panel for operations and financial oversight
5. Add booking status tracking and transaction monitoring
6. Test booking, payment, and role-based access workflows

---

## 12. Conclusion

This SRS defines the core requirements for a role-based booking platform for commercial passenger transport. The system focuses on online booking, secure payment, driver-side booking management, and super-admin oversight, while excluding real-time vehicle tracking.
