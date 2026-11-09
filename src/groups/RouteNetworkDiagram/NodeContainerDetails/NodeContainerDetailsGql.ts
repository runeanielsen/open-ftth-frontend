export interface NodeContainerDetailsResponse {
  utilityNetwork: {
    nodeContainer: {
      specification: {
        description: string;
      };
      manufacturer: {
        name: string;
      };
    };
  };
}

export const QUERY_NODE_CONTAINER_DETAILS = `
query ($nodeContainerId: ID!) {
  utilityNetwork {
    nodeContainer(nodeContainerId: $nodeContainerId) {
      manufacturer {
        name
      }
      specification {
        description
      }
    }
  }
}
`;
