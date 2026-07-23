import { redirect } from 'next/navigation';

// Root URL "/" → redirect to /groups
// The groups page itself redirects to /auth if not logged in
export default function Home() {
  redirect('/groups');
}
