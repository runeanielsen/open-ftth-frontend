import { useContext, useState, useEffect } from "react";
import { useSubscription, useClient } from "urql";
import { toast } from "react-toastify";
import { useTranslation } from "react-i18next";
import { MapContext } from "../../contexts/MapContext";
import EditDiagram from "./EditDiagram";
import ReadOnlyDiagram from "./ReadOnlyDiagram";
import Loading from "../../components/Loading";
import { DiagramProvider } from "./DiagramContext";
import { useLocation, useNavigate } from "react-router";
import {
  GET_DIAGRAM,
  DiagramQueryResponse,
  Envelope,
  Diagram,
  SCHEMATIC_DIAGRAM_UPDATED,
  DiagramUpdatedResponse,
} from "./DiagramWrapperGql";

type DiagramWrapperProps = {
  editable: boolean;
};

interface LocationParameters {
  type: string | null;
  id: string | null;
  x: number | null;
  y: number | null;
  zoomLevel: number | null;
}

function getUrlParameters(parametersString: string): LocationParameters {
  const params = new URLSearchParams(parametersString);

  const newParams = new URLSearchParams();
  for (const [name, value] of params) {
    newParams.append(name.toLowerCase(), value);
  }

  const type = newParams.get("type");
  const id = newParams.get("id");
  const x = newParams.get("x");
  const y = newParams.get("y");
  const zoomLevel = newParams.get("zoomlevel");

  return {
    type: type ? type : null,
    id: id ? id : null,
    x: x ? Number(x) : null,
    y: y ? Number(y) : null,
    zoomLevel: zoomLevel ? Number(zoomLevel) : null,
  };
}

function DiagramWrapper({ editable }: DiagramWrapperProps) {
  const client = useClient();
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const { identifiedFeature, setIdentifiedFeature } = useContext(MapContext);
  const [diagramObjects, setDiagramObjects] = useState<Diagram[]>([]);
  const [loading, setLoading] = useState(false);
  const [envelope, setEnvelope] = useState<Envelope>({
    maxX: 0,
    maxY: 0,
    minX: 0,
    minY: 0,
  });

  const [diagramSubscriptionResult] = useSubscription<DiagramUpdatedResponse>({
    query: SCHEMATIC_DIAGRAM_UPDATED,
    variables: { routeNetworkElementId: identifiedFeature?.id },
    pause: !identifiedFeature?.id,
  });

  // Makes it possible to use the browser history to go back and forwards between equipment.
  useEffect(() => {
    const { id, type, x, y, zoomLevel } = getUrlParameters(location.search);

    if (type !== null && id !== null) {
      setIdentifiedFeature({
        id: id,
        type: type as "RouteNode" | "RouteSegment",
        extraMapInformation:
          x && y && zoomLevel
            ? {
                xCoordinate: x,
                yCoordinate: y,
                zoomLevel: zoomLevel,
              }
            : null,
      });
    }
  }, [setIdentifiedFeature, location.search]);

  useEffect(() => {
    if (
      !identifiedFeature ||
      !identifiedFeature.id ||
      !identifiedFeature.type
    ) {
      return;
    }

    const params = identifiedFeature.extraMapInformation
      ? new URLSearchParams({
          id: identifiedFeature.id,
          type: identifiedFeature.type,
          x: identifiedFeature.extraMapInformation.xCoordinate.toString(),
          y: identifiedFeature.extraMapInformation.yCoordinate.toString(),
          zoomLevel: identifiedFeature.extraMapInformation.zoomLevel.toString(),
        })
      : new URLSearchParams({
          id: identifiedFeature.id,
          type: identifiedFeature.type,
        });

    // window.location is used instead of useLocation, so this effect only runs
    // when the identified feature changes and not on browser back/forward.
    const oldPath = `${window.location.pathname}${window.location.search}`;
    const newPath = `${window.location.pathname}?${params}`;

    if (oldPath !== newPath) {
      navigate(newPath);
    }
  }, [identifiedFeature, navigate]);

  useEffect(() => {
    if (!identifiedFeature?.id || !client) return;
    let cancelled = false;
    setLoading(true);

    client
      .query<DiagramQueryResponse>(GET_DIAGRAM, {
        routeNetworkElementId: identifiedFeature.id,
      })
      .toPromise()
      .then((r) => {
        // A newer diagram has been requested, so this result is stale.
        if (cancelled) return;
        if (r.data?.schematic?.buildDiagram) {
          const { diagramObjects, envelope } = r.data.schematic.buildDiagram;
          setDiagramObjects(diagramObjects);
          setEnvelope(envelope);
        } else {
          setDiagramObjects([]);
          // if none is found we reset the identified feature to avoid issues.
          setIdentifiedFeature({
            id: null,
            type: null,
            extraMapInformation: null,
          });
          // We replace the history to avoid the user getting confused and keep refreshing.
          navigate({ search: "" }, { replace: true });
          toast.error(t("COULD_NOT_LOAD_DIAGRAM"));
          console.error("Could not load diagram.", r);
        }
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [identifiedFeature?.id, client, t, setIdentifiedFeature, navigate]);

  useEffect(() => {
    if (!diagramSubscriptionResult?.data) return;

    const { diagramObjects, envelope } =
      diagramSubscriptionResult.data.schematicDiagramUpdated;

    setDiagramObjects([...diagramObjects]);
    setEnvelope({ ...envelope });
  }, [diagramSubscriptionResult]);

  // Only show the spinner on the initial load, afterwards the previous diagram
  // is kept on screen until the new one is ready to avoid the UI blinking.
  if (loading && diagramObjects.length === 0) return <Loading />;
  if (!identifiedFeature?.id) return <></>;

  return (
    <div
      className={
        loading ? "diagram-wrapper diagram-wrapper--loading" : "diagram-wrapper"
      }
    >
      {editable && (
        <EditDiagram
          diagramObjects={diagramObjects}
          envelope={envelope}
          loading={loading}
        />
      )}
      {!editable && (
        <ReadOnlyDiagram
          diagramObjects={diagramObjects}
          envelope={envelope}
          loading={loading}
        />
      )}
    </div>
  );
}

interface DiagramContextWrapperProps {
  editable: boolean;
}

function DiagramContextWrapper({ editable }: DiagramContextWrapperProps) {
  return (
    <DiagramProvider>
      <DiagramWrapper editable={editable} />
    </DiagramProvider>
  );
}

export default DiagramContextWrapper;
