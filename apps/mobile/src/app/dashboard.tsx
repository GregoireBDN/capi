import { Redirect } from 'expo-router'

/** The home screen's address on the web: notifications lead to it. */
export default function Dashboard() {
  return <Redirect href="/" />
}
