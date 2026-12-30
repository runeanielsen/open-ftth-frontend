import { Client } from "urql";

interface QueryTerminalEquipmentDetailsParams {
  terminalEquipmentOrTerminalId: string;
}

export function queryTerminalEquipmentDetails(
  client: Client,
  terminalEquipmentId: string,
) {
  return client
    .query<QueryTerminalEquipmentDetailsResponse>(
      QUERY_TERMINAL_EQUIPMENT_DETAILS,
      {
        terminalEquipmentOrTerminalId: terminalEquipmentId,
      } as QueryTerminalEquipmentDetailsParams,
    )
    .toPromise();
}

export function queryTerminalEquipmentSpecifications(client: Client) {
  return client
    .query<TerminalEquipmentSpecificationsResponse>(
      QUERY_TERMINAL_EQUIPMENT_SPECIFICATIONS,
      {},
    )
    .toPromise();
}

export function queryNearestAccessAddresses(
  client: Client,
  routeNodeId: string,
) {
  return client
    .query<QueryNearestAccessAddressesResponse>(
      QUERY_NEAREST_ACCESS_ADDRESSES,
      {
        routeNodeId: routeNodeId,
      } as QueryNearestAccessAddressesParams,
    )
    .toPromise();
}

export function updateTerminalEquipment(
  client: Client,
  params: MutationUpdateTerminalEquipmentParams,
) {
  return client
    .mutation<MutationUpdateTerminalEquipmentResponse>(
      MUTATION_UPDATE_TERMINAL_EQUIPMENT,
      params,
    )
    .toPromise();
}

export interface TerminalEquipment {
  id: string;
  name: string;
  specification: {
    category: string;
    id: string;
    isRackEquipment: boolean;
    isAddressable: boolean;
  };
  manufacturer?: {
    id: string;
  };
  addressInfo?: {
    remark: string;
    accessAddress: {
      id: string;
    };
    unitAddress: {
      id: string;
    };
  };
}

interface QueryTerminalEquipmentDetailsResponse {
  utilityNetwork: {
    terminalEquipment: TerminalEquipment;
  };
}

const QUERY_TERMINAL_EQUIPMENT_DETAILS = `
query ($terminalEquipmentOrTerminalId: ID!) {
  utilityNetwork {
    terminalEquipment(terminalEquipmentOrTerminalId: $terminalEquipmentOrTerminalId) {
      id
      name
      specification {
        category
        id
        isRackEquipment
        isAddressable
      }
      manufacturer {
        id
      }
      addressInfo {
        remark
        accessAddress {
          id
        }
        unitAddress {
          id
        }
      }
    }
  }
}
`;

interface TerminalEquipmentSpecificationsResponse {
  utilityNetwork: {
    terminalEquipmentSpecifications: TerminalEquipmentSpecification[];
    manufacturers: Manufacturer[];
  };
}

export interface TerminalEquipmentSpecification {
  id: string;
  name: string;
  category: string;
  isRackEquipment: boolean;
  manufacturerRefs: string[];
  isAddressable: boolean;
}

export interface Manufacturer {
  id: string;
  name: string;
  deprecated: boolean;
}

const QUERY_TERMINAL_EQUIPMENT_SPECIFICATIONS = `
query {
  utilityNetwork {
    terminalEquipmentSpecifications {
      id
      name
      category
      isRackEquipment
      manufacturerRefs
      isAddressable
    },
    manufacturers {
      id
      name
      deprecated
    }
  }
}`;

export interface UnitAddress {
  id: string;
  floorName: string;
  suitName: string;
  externalId: string;
}

interface AccessAddress {
  id: string;
  roadName: string;
  houseNumber: string;
  unitAddresses: UnitAddress[];
}

export interface NearestAccessAddress {
  distance: number;
  accessAddress: AccessAddress;
}

interface QueryNearestAccessAddressesResponse {
  addressService: {
    nearestAccessAddresses: NearestAccessAddress[];
  };
}

interface QueryNearestAccessAddressesParams {
  routeNodeId: string;
}

const QUERY_NEAREST_ACCESS_ADDRESSES = `
query($routeNodeId: ID!) {
  addressService {
    nearestAccessAddresses(routeNodeId: $routeNodeId, maxHits: 100) {
      distance
      accessAddress {
        id
        roadName
        houseNumber
        unitAddresses {
          id
          floorName
          suitName
          externalId
        }
      }
    }
  }
}`;

interface MutationUpdateTerminalEquipmentResponse {
  terminalEquipment: {
    updateProperties: {
      isSuccess: boolean;
      errorMessage: string;
      errorCode: string;
    };
  };
}

interface MutationUpdateTerminalEquipmentParams {
  terminalEquipmentId: string;
  terminalEquipmentSpecificationId: string;
  manufacturerId: string | null;
  namingInfo: {
    name: string | null;
  } | null;
  addressInfo: {
    accessAddressId: string | null;
    unitAddressId: string | null;
    remark: string | null;
  } | null;
}

const MUTATION_UPDATE_TERMINAL_EQUIPMENT = `
mutation (
$terminalEquipmentId: ID!,
$terminalEquipmentSpecificationId: ID!,
$manufacturerId: ID,
$namingInfo: NamingInfoInput,
$addressInfo: AddressInfoInput) {
  terminalEquipment {
    updateProperties (terminalEquipmentId: $terminalEquipmentId,
                      terminalEquipmentSpecificationId: $terminalEquipmentSpecificationId,
                      manufacturerId: $manufacturerId,
                      namingInfo: $namingInfo,
                      addressInfo: $addressInfo) {
      isSuccess
      errorMessage
      errorCode
    }
  }
}
`;
