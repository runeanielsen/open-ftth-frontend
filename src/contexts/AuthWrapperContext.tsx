import {
  createContext,
  ReactNode,
  useMemo,
  useEffect,
  useRef,
  useState,
} from "react";
import { Client, subscriptionExchange, Provider, fetchExchange } from "urql";
import { createClient as createWSClient } from "graphql-ws";
import { hasAuthParams, useAuth } from "react-oidc-context";
import Config from "../config";
import { authExchange } from "@urql/exchange-auth";

type AuthWrapperContextType = Record<string, never>;

const AuthWrapperContext = createContext<AuthWrapperContextType>({});

type AuthWrapperProviderProps = {
  children: ReactNode;
};

const AuthWrapperProvider = ({ children }: AuthWrapperProviderProps) => {
  const auth = useAuth();
  const [userLoaded, setUserLoaded] = useState<boolean>(false);
  const accessToken = useRef<string | null>(null);

  // HACK. This is done because we do not want to create a new client,
  // because if we do make a new client, the whole website refreshes everytime
  // a new user is being loaded.
  useEffect(() => {
    if (auth.user) {
      accessToken.current = auth.user.access_token;
      setUserLoaded(true);
    }
  }, [auth.user]);

  const client = useMemo(() => {
    if (!userLoaded) {
      return null;
    }

    if (!accessToken.current) {
      return null;
    }

    const subscriptionClient = createWSClient({
      url: `${Config.API_GATEWAY_WS_URI}/graphql`,
      lazy: false,
      // Keep reconnecting for as long as the page is open.
      retryAttempts: Infinity,
      shouldRetry: () => true,
      connectionParams: async () => {
        return {
          Authorization: `Bearer ${accessToken.current}`,
        };
      },
    });

    const client = new Client({
      url: `${Config.API_GATEWAY_HTTP_URI}/graphql`,
      requestPolicy: "network-only",
      // urql defaults to GET for queries, which the API rejects as CSRF protection.
      preferGetMethod: false,
      exchanges: [
        authExchange(async (utils) => {
          return {
            addAuthToOperation: (operation) => {
              if (!accessToken.current) {
                return operation;
              }

              return utils.appendHeaders(operation, {
                Authorization: `Bearer ${accessToken.current}`,
              });
            },
            didAuthError: (error) => {
              return error.graphQLErrors.some(
                (e) => e.extensions?.code === "ACCESS_DENIED",
              );
            },
            refreshAuth: async () => {
              // The token is renewed by react-oidc-context and kept up to date
              // in accessToken, so the retried operation picks up the new token.
            },
          };
        }),
        fetchExchange,
        subscriptionExchange({
          forwardSubscription: (request) => {
            const input = { ...request, query: request.query || "" };
            return {
              subscribe: (sink) => {
                const unsubscribe = subscriptionClient.subscribe(input, sink);
                return { unsubscribe };
              },
            };
          },
        }),
      ],
    });

    return client;
  }, [userLoaded]);

  // Redirect from an effect guarded by a ref, because redirecting during render
  // runs twice under StrictMode and the second redirect aborts the first one.
  const hasTriedSignin = useRef(false);

  // If the user presses back on the Keycloak login page, the browser can
  // restore this page from its back/forward cache with the redirect already
  // marked as tried, leaving a blank page. Allow the redirect again.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        hasTriedSignin.current = false;
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  useEffect(() => {
    if (auth.isAuthenticated) {
      // Allow a new redirect if the user later gets signed out.
      hasTriedSignin.current = false;
    } else if (
      !hasAuthParams() &&
      !auth.activeNavigator &&
      !auth.isLoading &&
      !auth.error &&
      !hasTriedSignin.current
    ) {
      hasTriedSignin.current = true;
      // Navigates the browser to the Keycloak login page. The promise is
      // intentionally not awaited (effects cannot be async, and the page is
      // leaving anyway). Errors are not lost: react-oidc-context catches them
      // and exposes them through auth.error, which is rendered below.
      void auth.signinRedirect();
    }
  }, [auth]);

  if (auth.isLoading) {
    return <></>;
  }

  if (auth.error) {
    return <div>Failed to authorize the user: {auth.error.message}</div>;
  }

  if (client === null) {
    return <></>;
  }

  return (
    <AuthWrapperContext.Provider value={{}}>
      <Provider value={client}>{children}</Provider>
    </AuthWrapperContext.Provider>
  );
};

export { AuthWrapperContext, AuthWrapperProvider };
