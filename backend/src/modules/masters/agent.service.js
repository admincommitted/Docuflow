import fs from 'node:fs';
import { and, desc, eq, ne, sql } from 'drizzle-orm';
import { db } from '../../config/database.js';
import { clientAliases, clients, clientsAddress, kyCdocument } from '../../db/schema/index.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../core/http/index.js';
import { physicalPathOf, saveUpload } from '../customs/operation/operation.files.js';
import { isFullAccess } from '../auth/permissions.js';
import { execObjects, isActive, istNow, stamp, upper } from './common.js';

// Agent Master / Report (old /Client): agent (clients) + aliases + addresses + KYC documents.
// The old app wrote agents and aliases with Entity Framework and addresses / KYC with procedures; same here.

const agentColumns = {
  id: clients.clientId,
  name: clients.clientName,
  type: clients.clientType,
  parentName: clients.subClientOf,
  mobile: clients.clientMob,
  email: clients.clientEmail,
  pan: clients.pan,
  gstNo: clients.gstNo,
  legalName: clients.legalNameOfBussiness,
  constitution: clients.constitutionOfBussiness,
  hsnNo: clients.hsnNo,
  natureOfBusiness: clients.serviceNature,
  marketPerson: clients.clientMarketPerson,
  portalId: clients.clientPortalId,
  status: clients.status,
  createdBy: clients.createdBy,
  created: clients.createdDateTime,
  updatedBy: clients.updatedBy,
  updated: clients.updatedDateTime,
};

const toAgent = ({ status, created, updated, ...row }) => ({
  ...row,
  active: isActive(status),
  created: stamp(created),
  updated: stamp(updated),
});

/** Every agent (active and inactive) with its KYC file and address counts. */
export async function listAgents() {
  const rows = await db
    .select({
      ...agentColumns,
      // written out: drizzle renders the outer column unqualified, which the subquery reads as its own client_id
      kycCount:
        sql`(SELECT COUNT(*) FROM KYCdocument k WHERE k.client_id = CAST([clients].[client_id] AS varchar(20)) AND k.status = '1')`.mapWith(
          Number,
        ),
      addressCount: sql`(SELECT COUNT(*) FROM clients_address a WHERE a.client_id = [clients].[client_id])`.mapWith(
        Number,
      ),
    })
    .from(clients)
    .orderBy(desc(clients.clientId));
  return rows.map(toAgent);
}

async function findAgent(id) {
  const [row] = await db.select(agentColumns).from(clients).where(eq(clients.clientId, id));
  if (!row) throw new NotFoundError('Agent not found');
  return row;
}

/** One agent with its aliases, addresses and KYC files (the old page's right side). */
export async function agentDetails(id) {
  const agent = await findAgent(id);
  const [aliases, addresses, kycFiles] = await Promise.all([
    db.select({ name: clientAliases.clientAliasName }).from(clientAliases).where(eq(clientAliases.clientId, id)),
    listAddresses(id),
    listKycFiles(id),
  ]);
  return { ...toAgent(agent), aliases: aliases.map((alias) => alias.name), addresses, kycFiles };
}

async function assertUniqueName(name, exceptId) {
  const [twin] = await db
    .select({ id: clients.clientId })
    .from(clients)
    .where(and(eq(clients.clientName, name), exceptId ? ne(clients.clientId, exceptId) : undefined));
  if (twin) throw new ConflictError(`Agent ${name} already exists`);
}

const agentValues = (input) => ({
  clientName: upper(input.name),
  clientType: input.type,
  subClientOf: upper(input.parentName) || null,
  clientMob: input.mobile,
  clientEmail: upper(input.email),
  pan: upper(input.pan),
  gstNo: upper(input.gstNo),
  legalNameOfBussiness: upper(input.legalName),
  constitutionOfBussiness: upper(input.constitution),
  hsnNo: input.hsnNo ?? '0',
  serviceNature: upper(input.natureOfBusiness),
  clientMarketPerson: upper(input.marketPerson),
});

const uniqueAliases = (aliases) => [...new Set(aliases.map((alias) => upper(alias)).filter(Boolean))];

/** Returns the new agent's id. Portal id / password become "CCC" + id (CCC007), as the old app did. */
export async function createAgent(input, userName) {
  const values = agentValues(input);
  await assertUniqueName(values.clientName);
  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(clients)
      .output({ id: clients.clientId })
      .values({ ...values, status: '1', createdBy: userName, createdDateTime: istNow() });
    const portal = `CCC${String(created.id).padStart(3, '0')}`;
    await tx
      .update(clients)
      .set({ clientPortalId: portal, clientPortalPassword: portal })
      .where(eq(clients.clientId, created.id));
    const aliases = uniqueAliases(input.aliases);
    if (aliases.length) {
      await tx.insert(clientAliases).values(aliases.map((alias) => ({ clientId: created.id, clientAliasName: alias })));
    }
    return created.id;
  });
}

/** Status stays as it is (the old update made the agent active again). Aliases are replaced by the given list. */
export async function updateAgent(id, input, userName) {
  await findAgent(id);
  const values = agentValues(input);
  await assertUniqueName(values.clientName, id);
  await db.transaction(async (tx) => {
    await tx
      .update(clients)
      .set({ ...values, updatedBy: userName, updatedDateTime: istNow() })
      .where(eq(clients.clientId, id));
    await tx.delete(clientAliases).where(eq(clientAliases.clientId, id));
    const aliases = uniqueAliases(input.aliases);
    if (aliases.length) {
      await tx.insert(clientAliases).values(aliases.map((alias) => ({ clientId: id, clientAliasName: alias })));
    }
  });
}

export async function setAgentActive(id, active) {
  await findAgent(id);
  if (active) await execObjects(sql`EXEC Active_Client @client_id = ${id}`);
  else await execObjects(sql`EXEC Inactive_Client @client_id = ${id}`);
}

// ---------- Addresses ----------
const addressColumns = {
  id: clientsAddress.id,
  contactPerson: clientsAddress.contactPerson,
  line1: clientsAddress.addressLine1,
  line2: clientsAddress.addressLine2,
  city: clientsAddress.city,
  state: clientsAddress.state,
  country: clientsAddress.country,
  pincode: clientsAddress.pincode,
  mobile1: clientsAddress.mob1,
  mobile2: clientsAddress.mob2,
  gstNo: clientsAddress.addGST,
};

export const listAddresses = (clientId) =>
  db.select(addressColumns).from(clientsAddress).where(eq(clientsAddress.clientId, clientId));

const addressValues = (input) => ({
  contactPerson: upper(input.contactPerson),
  addressLine1: upper(input.line1),
  addressLine2: upper(input.line2),
  city: upper(input.city),
  state: upper(input.state),
  country: upper(input.country),
  pincode: input.pincode,
  mob1: input.mobile1,
  mob2: input.mobile2,
  addGST: upper(input.gstNo),
});

export async function addAddress(clientId, input, userName) {
  await findAgent(clientId);
  const value = addressValues(input);
  // the old page sent "N/A" for the columns it never asked for
  const [result] = await execObjects(sql`EXEC insert_client_address @client_id = ${clientId},
    @contact_person = ${value.contactPerson}, @address_line_1 = ${value.addressLine1},
    @address_line_2 = ${value.addressLine2}, @city = ${value.city}, @pincode = ${value.pincode},
    @state = ${value.state}, @country = ${value.country}, @ctx_type = ${'N/A'}, @ctx_state = ${'N/A'},
    @ctx_state_code = ${'N/A'}, @reg_no = ${'N/A'}, @mob1 = ${value.mob1}, @mob2 = ${value.mob2},
    @fax_no = ${'N/A'}, @created_by = ${userName}, @created_date_time = ${istNow()}, @status = ${'1'},
    @addGST = ${value.addGST}`);
  if (result && Number(result.Result) === 0) throw new ConflictError('The address was not saved');
}

async function findAddress(clientId, addressId) {
  const [row] = await db
    .select({ id: clientsAddress.id })
    .from(clientsAddress)
    .where(and(eq(clientsAddress.id, addressId), eq(clientsAddress.clientId, clientId)));
  if (!row) throw new NotFoundError('Address not found');
}

/** New: the old page could only add and delete an address. */
export async function updateAddress(clientId, addressId, input, userName) {
  await findAddress(clientId, addressId);
  await db
    .update(clientsAddress)
    .set({ ...addressValues(input), updatedBy: userName, updatedDateTime: istNow() })
    .where(eq(clientsAddress.id, addressId));
}

export async function deleteAddress(clientId, addressId) {
  await findAddress(clientId, addressId);
  await execObjects(sql`EXEC Delete_Client_Address @address_id = ${addressId}`);
}

// ---------- KYC documents ----------
export async function listKycFiles(clientId) {
  const rows = await db
    .select({ id: kyCdocument.id, name: kyCdocument.docName, path: kyCdocument.docPath })
    .from(kyCdocument)
    .where(and(eq(kyCdocument.clientId, String(clientId)), eq(kyCdocument.status, '1')))
    .orderBy(desc(kyCdocument.id));
  return rows.map(({ path, ...row }) => ({ ...row, onServer: Boolean(physicalPathOf(path)) }));
}

// the old name: "<IST date time> FILE <name>" with everything but letters, digits and "." made "_"
function kycFileName(originalName) {
  const now = new Date(Date.now() + 330 * 60 * 1000);
  const time = `${now.getUTCDate()}_${now.getUTCMonth() + 1}_${now.getUTCFullYear()}_${now.getUTCHours()}_${now.getUTCMinutes()}_${now.getUTCSeconds()}`;
  return `${time}_FILE_${originalName}`.replace(/[^0-9a-zA-Z.]/g, '_');
}

export async function addKycFiles(clientId, files) {
  await findAgent(clientId);
  for (const file of files) {
    const { storedPath } = await saveUpload('KYCdocuments', file, kycFileName(file.originalname));
    await execObjects(sql`EXEC insert_kyc_file @client_id = ${String(clientId)}, @docName = ${file.originalname},
      @docPath = ${storedPath}, @status = ${'1'}`);
  }
}

async function findKyc(clientId, kycId) {
  const [row] = await db
    .select({ path: kyCdocument.docPath })
    .from(kyCdocument)
    .where(and(eq(kyCdocument.id, kycId), eq(kyCdocument.clientId, String(clientId)), eq(kyCdocument.status, '1')));
  if (!row) throw new NotFoundError('KYC file not found');
  return row;
}

/** As in the old page only ADMIN / DIRECTOR remove a KYC file; it is only marked removed (status 0). */
export async function removeKycFile(clientId, kycId, user) {
  if (!isFullAccess({ designation: '', accessRole: (user.roles || []).join(',') })) {
    throw new ForbiddenError('Only an admin or director can remove a KYC file');
  }
  await findKyc(clientId, kycId);
  await execObjects(sql`EXEC remove_KYC @kyc_id = ${kycId}`);
}

export async function kycFilePath(clientId, kycId) {
  const { path } = await findKyc(clientId, kycId);
  const fullPath = physicalPathOf(path);
  if (!fullPath || !fs.existsSync(fullPath)) {
    throw new NotFoundError('File not found.');
  }
  return fullPath;
}
