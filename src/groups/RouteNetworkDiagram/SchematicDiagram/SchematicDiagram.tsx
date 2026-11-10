import { Feature } from "geojson";
import {
  Map,
  MapGeoJSONFeature,
  PointLike,
  NavigationControl,
  MapMouseEvent,
  setWorkerUrl,
} from "maplibre-gl";
import { DiagramContext } from "../DiagramContext";
import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  createFeature,
  createSource,
  getLayer,
  innerConduitSelect,
  nodeContainerSideSelect,
  outerConduitSelect,
  nodeContainerSelect,
  rackSelect,
  terminalEquipmentSelect,
  fiberCableSymbolLayer,
  fiberCableUnderLayer,
  freeRackSpaceSelect,
} from "./diagramLayer";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

interface Envelope {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

interface Diagram {
  refId?: string;
  style: string;
  label?: string;
  geometry: Geometry;
  drawingOrder: number;
  properties?: { name: string; value: string }[];
}

interface Geometry {
  type: string;
  coordinates: string;
}

type SchematicDiagramProps = {
  diagramObjects: Diagram[];
  envelope: Envelope;
  onSelectFeature: (feature: MapGeoJSONFeature) => void;
  editMode: boolean;
  routeElementId: string;
  schematicHighlight: boolean;
  loading: boolean;
};

interface SchematicPosition {
  envelope: Envelope;
  zoom: number;
}

setWorkerUrl(workerUrl);

const loadDiagram = (map: Map, diagramObjects: Diagram[]) => {
  const t: { [id: string]: Feature[] } = {};

  diagramObjects.forEach((x, i) => {
    const feature = createFeature(
      i,
      x.label ?? "",
      x.geometry.type,
      x.geometry.coordinates,
      x.style,
      x.refId ?? "",
      x.drawingOrder,
      x.properties,
    );

    let styleName = x.style;
    if (styleName.startsWith("InnerConduit")) {
      styleName = "InnerConduit";
    } else if (styleName.startsWith("OuterConduit")) {
      styleName = "OuterConduit";
    } else if (styleName.startsWith("NodeContainerSide")) {
      styleName = "NodeContainerSide";
    } else if (
      styleName === "TerminalEquipment" ||
      styleName === "TerminalEquipmentWithProperties"
    ) {
      styleName = "TerminalEquipment";
    }

    if (!t[styleName]) {
      t[styleName] = [];
    }

    t[styleName].push(feature);
  });

  for (const key in t) {
    const features = t[key];
    const source = createSource(features);
    map.addSource(key, source);
  }

  diagramObjects.forEach((x) => {
    const layer = getLayer(x.style);

    if (!map.getLayer(layer.id)) {
      map.addLayer(layer);
    }
  });
};

function mapFitBounds(envelope: Envelope, map: Map, zoom: number | null) {
  const extraOptions = zoom
    ? {
        zoom: zoom,
      }
    : {};

  map.fitBounds(
    [
      [envelope.minX, envelope.minY],
      [envelope.maxX, envelope.maxY],
    ],
    {
      ...extraOptions,
      animate: false,
    },
  );
}

function hoverPointer(
  featureNames: string[],
  map: Map,
  enableHoverColor: boolean,
) {
  const mouseMoveFn = (e: MapMouseEvent) => {
    const bbox: [PointLike, PointLike] = [
      [e.point.x, e.point.y],
      [e.point.x, e.point.y],
    ];

    const features = map
      .queryRenderedFeatures(bbox)
      .filter((x) => featureNames.find((y) => y === x.source))
      .sort(
        (x, y) =>
          (y.properties?.drawingOrder ?? 0) - (x.properties?.drawingOrder ?? 0),
      );

    const feature = features.length > 0 ? features[0] : null;

    if (!feature) return;

    if (enableHoverColor) {
      featureNames.forEach((source) => {
        map
          .querySourceFeatures(source, {
            sourceLayer: source,
          })
          .forEach((x) => {
            map.setFeatureState(
              { source: source, id: x.id },
              { hovered: false },
            );
          });
      });

      map.setFeatureState(
        { source: feature.source, id: feature.id },
        { hovered: true },
      );
    }

    map.getCanvas().style.cursor = "pointer";
  };

  const mouseLeaveFn = () => {
    if (enableHoverColor) {
      featureNames.forEach((source) => {
        map
          .querySourceFeatures(source, {
            sourceLayer: source,
          })
          .forEach((x) => {
            map.setFeatureState(
              { source: source, id: x.id },
              { hovered: false },
            );
          });
      });
    }

    map.getCanvas().style.cursor = "";
  };

  map.on("mousemove", featureNames, mouseMoveFn);
  map.on("mouseleave", featureNames, mouseLeaveFn);

  // Cleanup
  return () => {
    map.off("mousemove", featureNames, mouseMoveFn);
    map.off("mouseleave", featureNames, mouseLeaveFn);
  };
}

// The diagram is rendered at least at twice the resolution and scaled down by
// the browser, so the edges and text are smooth on normal-density screens.
function diagramPixelRatio() {
  return Math.max(window.devicePixelRatio, 2);
}

// Copies what is currently drawn on the map to the snapshot canvas.
// Returns true if a snapshot was taken.
function captureSnapshot(map: Map, snapshot: HTMLCanvasElement | null) {
  const canvas = map.getCanvas();
  if (!snapshot || canvas.width === 0 || canvas.height === 0) return false;

  // Redraw synchronously so the WebGL drawing buffer is valid when copied.
  map.redraw();
  snapshot.width = canvas.width;
  snapshot.height = canvas.height;
  // Fixed to the size at capture time, so the snapshot is never stretched if
  // the diagram size changes before the next diagram has rendered.
  snapshot.style.width = `${canvas.clientWidth}px`;
  snapshot.style.height = `${canvas.clientHeight}px`;
  snapshot.getContext("2d")?.drawImage(canvas, 0, 0);
  return true;
}

function resizeHandler(map: Map) {
  setTimeout(() => {
    // The window might have been moved to a screen with another pixel ratio.
    if (map.getPixelRatio() !== diagramPixelRatio()) {
      map.setPixelRatio(diagramPixelRatio());
    }
    map.resize();
  }, 1);
}

function clearSelected(map: Map, source: string): void {
  map
    .querySourceFeatures(source, {
      sourceLayer: source,
    })
    .forEach((x) => {
      map.setFeatureState({ source: source, id: x.id }, { selected: false });
    });
}

function clickHiglight(
  featureNames: string[],
  map: Map,
  callback: (feature: MapGeoJSONFeature) => void,
  editMode: boolean,
) {
  return (e: MapMouseEvent) => {
    const bbox: [PointLike, PointLike] = [
      [e.point.x, e.point.y],
      [e.point.x, e.point.y],
    ];

    const features = map
      .queryRenderedFeatures(bbox)
      .filter((x) => featureNames.find((y) => y === x.source))
      .sort(
        (x, y) =>
          (y.properties?.drawingOrder ?? 0) - (x.properties?.drawingOrder ?? 0),
      );

    const feature = features.length > 0 ? features[0] : null;
    if (!feature) return;

    feature.state.selected = !feature.state.selected;

    if (!editMode) {
      const clearHighlight = (
        (map: Map) => (source: string) =>
          clearSelected(map, source)
      )(map);

      featureNames.forEach((x) => {
        clearHighlight(x);
      });
    }

    map.setFeatureState(
      { source: feature.source, id: feature.id },
      { selected: feature.state.selected },
    );

    if (callback) callback(feature);
  };
}

function SchematicDiagram({
  diagramObjects,
  envelope,
  onSelectFeature,
  editMode,
  routeElementId,
  schematicHighlight,
  loading,
}: SchematicDiagramProps) {
  const { map, setMap, reRender } = useContext(DiagramContext);
  const position = useRef<SchematicPosition | null>(null);
  // The previous diagram is shown as a snapshot until the new one has
  // fully rendered, so the diagram is never shown half drawn.
  const snapshotRef = useRef<HTMLCanvasElement>(null);
  const hasSnapshot = useRef(false);
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    position.current = null;
  }, [routeElementId]);

  useLayoutEffect(() => {
    if (map) return;

    const newMap = new Map({
      container: "schematic-diagram-container",
      style: {
        version: 8,
        sources: {},
        layers: [],
        glyphs: "/fonts/{fontstack}/{range}.pbf",
      },
      minZoom: 8,
      center: [0.014, 0.014],
      dragRotate: false,
      doubleClickZoom: false,
      pixelRatio: diagramPixelRatio(),
      // Smooths the edges of lines and outlines, they look jagged without it.
      canvasContextAttributes: { antialias: true },
      // Labels are shown at once instead of fading in, otherwise the map is
      // not idle until the fade is done which delays showing the new diagram.
      fadeDuration: 0,
    });

    newMap.touchZoomRotate.disableRotation();

    newMap.on("load", () => {
      if (!map) {
        setMap(newMap);
      }
    });

    newMap.addControl(
      new NavigationControl({
        showCompass: false,
      }),
      "top-left",
    );
  }, [map, setMap, diagramObjects]);

  useLayoutEffect(() => {
    if (diagramObjects.length === 0 || !map) {
      // Nothing will be rendered, so the snapshot should not be kept around.
      hasSnapshot.current = false;
      setRendering(false);
      return;
    }

    loadDiagram(map, diagramObjects);
    const hasInnerConduit = diagramObjects.find((x) =>
      x.style.startsWith("InnerConduit"),
    );

    const hasOuterConduit = diagramObjects.find((x) =>
      x.style.startsWith("OuterConduit"),
    );

    const hasNodeContainerSide = diagramObjects.find((x) =>
      x.style.startsWith("NodeContainerSide"),
    );

    const hasNodeContainer = diagramObjects.find((x) =>
      x.style.startsWith("NodeContainer"),
    );

    const hasRack = diagramObjects.find((x) => x.style.startsWith("Rack"));

    const hasTerminalEquipment = diagramObjects.find((x) =>
      x.style.startsWith("TerminalEquipment"),
    );

    const hasFiberCable = diagramObjects.find((x) =>
      x.style.startsWith("FiberCable"),
    );

    const hasFreeRackSpace = diagramObjects.find((x) =>
      x.style.startsWith("FreeRackSpace"),
    );

    const interactableObject: string[] = [];
    if (hasInnerConduit) {
      map.addLayer(innerConduitSelect);
      interactableObject.push("InnerConduit");
    }

    if (hasOuterConduit) {
      map.addLayer(outerConduitSelect);
      interactableObject.push("OuterConduit");
    }

    if (hasNodeContainer) {
      map.addLayer(nodeContainerSelect);
      interactableObject.push("NodeContainer");
    }

    if (hasNodeContainerSide && editMode) {
      map.addLayer(nodeContainerSideSelect);
      interactableObject.push("NodeContainerSide");
    } else if (hasNodeContainerSide) {
      map.addLayer(nodeContainerSideSelect);
    }

    if (hasRack) {
      map.addLayer(rackSelect);
      interactableObject.push("Rack");
    }

    if (hasTerminalEquipment) {
      map.addLayer(terminalEquipmentSelect);
      interactableObject.push("TerminalEquipment");
    }

    if (hasFiberCable) {
      map.addLayer(fiberCableUnderLayer);
      map.addLayer(fiberCableSymbolLayer);
      interactableObject.push("FiberCable");
    }

    if (hasFreeRackSpace) {
      map.addLayer(freeRackSpaceSelect);
      interactableObject.push("FreeRackSpace");
    }

    const clickHighlightHandler = clickHiglight(
      interactableObject,
      map,
      onSelectFeature,
      editMode,
    );
    map.on("click", clickHighlightHandler);

    reRender();
    map.resize();

    const savePosition = () => {
      const bounds = map.getBounds();
      const zoom = map.getZoom();
      position.current = {
        envelope: {
          minX: bounds.getWest(),
          minY: bounds.getSouth(),
          maxX: bounds.getEast(),
          maxY: bounds.getNorth(),
        },
        zoom: zoom,
      };
    };

    map.on("dragend", savePosition);
    map.on("zoomend", savePosition);

    const resizeCallbackHandler = () => resizeHandler(map);
    window.addEventListener("resize", resizeCallbackHandler);

    // Keep showing the snapshot of the previous diagram until the map is idle,
    // meaning everything including labels has been rendered.
    let snapshotTimeout: ReturnType<typeof setTimeout> | undefined;
    const hideSnapshot = () => {
      clearTimeout(snapshotTimeout);
      hasSnapshot.current = false;
      setRendering(false);
    };

    if (hasSnapshot.current) {
      setRendering(true);
      map.once("idle", hideSnapshot);
      // Fallback in case the idle event never fires.
      snapshotTimeout = setTimeout(hideSnapshot, 1000);
    }

    return () => {
      map.off("idle", hideSnapshot);
      clearTimeout(snapshotTimeout);

      // If the previous snapshot is still shown, the current diagram might not
      // be fully rendered yet, so we keep the old snapshot instead.
      if (!hasSnapshot.current) {
        hasSnapshot.current = captureSnapshot(map, snapshotRef.current);
      }

      const layers = map.getStyle().layers;
      if (layers) {
        layers.forEach((x) => {
          map.removeLayer(x.id);
        });
      }

      Object.keys(map.getStyle().sources ?? {}).forEach((x) => {
        map.removeSource(x);
      });

      map.off("click", clickHighlightHandler);
      map.getCanvas().style.cursor = "";

      map.off("dragend", savePosition);
      map.off("zoomend", savePosition);
      window.removeEventListener("resize", resizeCallbackHandler);
    };
  }, [diagramObjects, envelope, onSelectFeature, editMode, map, reRender]);

  useLayoutEffect(() => {
    if (!map || diagramObjects.length === 0) return;
    if (position.current) {
      mapFitBounds(position.current.envelope, map, position.current.zoom);
    } else {
      mapFitBounds(envelope, map, null);
    }
  }, [map, envelope, diagramObjects]);

  useLayoutEffect(() => {
    if (!map) return;

    const interactableObject: string[] = [
      "InnerConduit",
      "OuterConduit",
      "NodeContainer",
      "NodeContainerSide",
      "Rack",
      "TerminalEquipment",
      "FiberCable",
      "FreeRackSpace",
    ];

    const cleanupHoverPointerFn = hoverPointer(
      interactableObject,
      map,
      schematicHighlight,
    );

    return () => {
      cleanupHoverPointerFn();
    };
  }, [map, schematicHighlight, editMode]);

  return (
    <div
      className={[
        "schematic-diagram",
        !editMode && "schematic-diagram--read-only",
        (loading || rendering) && "schematic-diagram--loading",
        rendering && "schematic-diagram--rendering",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div
        id="schematic-diagram-container"
        className="schematic-diagram-container"
      ></div>
      <canvas ref={snapshotRef} className="schematic-diagram-snapshot" />
    </div>
  );
}

export default SchematicDiagram;
