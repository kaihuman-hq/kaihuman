import { Redirect } from 'expo-router';

/** Tasks now lives in the Board hub; old links, notifications and shortcuts land on its Tasks mode. */
export default function Tasks() {
  return <Redirect href="/board?mode=tasks" />;
}
