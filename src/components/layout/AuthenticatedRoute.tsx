import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { authenticated, restore } from "../../utils/centralSession";
import { getAccessTokenSubject, subscribeAccessToken } from "../../utils/accessToken";

export function AuthenticatedRoute() {
  const location = useLocation();
  const [ready, setReady] = useState(authenticated);
  const [active, setActive] = useState(authenticated);
  const [subject, setSubject] = useState(getAccessTokenSubject);
  useEffect(() => {
    let mounted = true;
    const sync = () => {
      if (mounted) {
        setActive(authenticated());
        setSubject(getAccessTokenSubject());
      }
    };
    const stop = subscribeAccessToken(sync);
    if (!authenticated())
      void restore().finally(() => {
        if (mounted) {
          sync();
          setReady(true);
        }
      });
    else {
      sync();
      setReady(true);
    }
    return () => {
      mounted = false;
      stop();
    };
  }, []);
  if (!ready) return <p>Restoring your session…</p>;
  return active ? (
    <Outlet key={subject ?? "authenticated"} />
  ) : (
    <Navigate
      replace
      to={
        "/login?redirect=" +
        encodeURIComponent(location.pathname + location.search + location.hash)
      }
    />
  );
}
