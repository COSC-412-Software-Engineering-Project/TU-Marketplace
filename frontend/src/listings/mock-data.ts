import { Listing, MOCK_USER_ID } from './model';

// Illustrative stock photos; uploaded device URIs replace these for new listings.
const photo = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=900&q=80`;
export const initialListings: Listing[] = [
  {
    id: 'demo-1', sellerId: MOCK_USER_ID, title: 'Study Laptop', price: 240,
    category: 'Electronics', condition: 'Good', description: 'Works great for coursework. Charging cable included.',
    images: [photo('photo-1496181133206-80ce9b88a853'), photo('photo-1517336714731-489689fd1ca8')],
    preferredMeetupLocation: 'University Union', contactEmail: 'demo.seller@example.com',
    status: 'Available', createdAt: '2026-11-01T12:00:00Z',
  },
  {
    id: 'demo-2', sellerId: 'student-2', title: 'Desk Lamp', price: 15,
    category: 'Dorm Supplies', condition: 'Like New', description: 'Desk lamp for late-night studying.',
    images: [photo('photo-1507473885765-e6ed057f782c')], preferredMeetupLocation: 'Cook Library',
    contactPhone: '202-555-0102', status: 'Available', createdAt: '2026-11-02T12:00:00Z',
  },
  {
    id: 'demo-3', sellerId: 'student-3', title: 'Course Textbooks', price: 25,
    category: 'Textbooks', condition: 'Good', description: 'Clean pages with a few highlighted sections.',
    images: [photo('photo-1544947950-fa07a98d237f')], preferredMeetupLocation: 'College of Liberal Arts',
    contactEmail: 'books.demo@example.com', contactPhone: '202-555-0103', status: 'Available', createdAt: '2026-11-03T12:00:00Z',
  },
  {
    id: 'demo-4', sellerId: 'student-4', title: 'Dorm Plant', price: 10,
    category: 'Dorm Supplies', condition: 'Good', description: 'Potted plant for your dorm. Pickup on campus.',
    images: [photo('photo-1416879595882-3373a0480b5b')], preferredMeetupLocation: 'West Village',
    contactEmail: 'plant.demo@example.com', status: 'Available', createdAt: '2026-11-03T13:00:00Z',
  },
  {
    id: 'demo-5', sellerId: MOCK_USER_ID, title: 'Office Chair', price: 30,
    category: 'Furniture', condition: 'Good', description: 'Comfortable chair, no tears.',
    images: [photo('photo-1592789705501-f9ae4278a3c9')], preferredMeetupLocation: 'Science Complex',
    contactEmail: 'demo.seller@example.com', status: 'Available', createdAt: '2026-11-04T12:00:00Z',
  },
  {
    id: 'demo-6', sellerId: MOCK_USER_ID, title: 'Campus Hoodie', price: 20,
    category: 'Clothing', condition: 'Like New', description: 'Size medium, barely worn.',
    images: [photo('photo-1556821840-3a63f95609a7')], preferredMeetupLocation: 'SECU Arena',
    contactPhone: '202-555-0101', status: 'Sold', createdAt: '2026-11-01T10:00:00Z',
  },
];
