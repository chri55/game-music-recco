import { useLazyGetHealthQuery } from "../store/api";

const Home = (): JSX.Element => {
  const [getHealth, { isLoading: isHealthLoading, data: healthData}] = useLazyGetHealthQuery();

  return <>
    <button onClick={() => getHealth()}>Click to load health data</button>
    {isHealthLoading ? <>Loading...</> : <span>Health: {JSON.stringify(healthData)}</span>}
  </>
}

export default Home;
