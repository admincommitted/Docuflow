import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { ApiResponse, BadRequestError } from '../../core/http/index.js';
import { requirePage } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validate.middleware.js';
import { id, requiredText, text } from '../../core/validation/index.js';
import { PAGES } from '../auth/permissions.js';
import * as service from './agent.service.js';
import { activeBody, idParams } from './masters.validation.js';

/** /api/masters/agents - Agent Master (old /Client: agent, aliases, addresses, KYC files) and Agent Report */
const router = Router();
const canView = requirePage(PAGES.masterAgent, PAGES.masterAgentReport);
const canEdit = requirePage(PAGES.masterAgent);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 20 } });

const AGENT_TYPES = ['Direct', 'Agent', 'Shipper', 'Consignee'];

const mobile = text(10).refine((value) => !value || /^\d{10}$/.test(value), 'Mobile must be 10 digits');

const agentBody = z.object({
  name: requiredText(200, 'Trade name'),
  type: z.enum(AGENT_TYPES, { error: 'Pick the agent type' }),
  parentName: text(200),
  mobile,
  email: text(200).refine((value) => !value || z.email().safeParse(value).success, 'E-mail is not valid'),
  pan: text(100),
  gstNo: text(100),
  legalName: text(100),
  constitution: text(100),
  hsnNo: text(100).refine((value) => !value || /^\d+$/.test(value), 'HSN No must be a number'),
  natureOfBusiness: text(100),
  marketPerson: text(200),
  aliases: z.array(z.string().trim().max(255)).max(50).default([]),
});

const addressBody = z.object({
  contactPerson: text(200),
  line1: requiredText(500, 'Address 1'),
  line2: requiredText(500, 'Address 2'),
  city: requiredText(100, 'City'),
  state: requiredText(50, 'State'),
  country: requiredText(50, 'Country'),
  pincode: requiredText(10, 'Pin'),
  mobile1: mobile,
  mobile2: mobile,
  gstNo: text(100),
});

const addressParams = z.object({ id, addressId: id });
const kycParams = z.object({ id, kycId: id });

router.get('/', canView, async (req, res) => {
  ApiResponse.success(res, await service.listAgents());
});
router.get('/:id', canView, validate({ params: idParams }), async (req, res) => {
  ApiResponse.success(res, await service.agentDetails(req.valid.params.id));
});
router.post('/', canEdit, validate({ body: agentBody }), async (req, res) => {
  const agentId = await service.createAgent(req.valid.body, req.user.name);
  ApiResponse.created(res, { id: agentId }, 'Agent added');
});
router.put('/:id', canEdit, validate({ params: idParams, body: agentBody }), async (req, res) => {
  await service.updateAgent(req.valid.params.id, req.valid.body, req.user.name);
  ApiResponse.success(res, null, 'Agent saved');
});
router.patch('/:id/active', canEdit, validate({ params: idParams, body: activeBody }), async (req, res) => {
  await service.setAgentActive(req.valid.params.id, req.valid.body.active);
  ApiResponse.success(res, null, req.valid.body.active ? 'Agent enabled' : 'Agent disabled');
});

router.post('/:id/addresses', canEdit, validate({ params: idParams, body: addressBody }), async (req, res) => {
  await service.addAddress(req.valid.params.id, req.valid.body, req.user.name);
  ApiResponse.created(res, null, 'Address added');
});
router.put(
  '/:id/addresses/:addressId',
  canEdit,
  validate({ params: addressParams, body: addressBody }),
  async (req, res) => {
    const { id: agentId, addressId } = req.valid.params;
    await service.updateAddress(agentId, addressId, req.valid.body, req.user.name);
    ApiResponse.success(res, null, 'Address saved');
  },
);
router.delete('/:id/addresses/:addressId', canEdit, validate({ params: addressParams }), async (req, res) => {
  await service.deleteAddress(req.valid.params.id, req.valid.params.addressId);
  ApiResponse.success(res, null, 'Address deleted');
});

router.post('/:id/kyc', canEdit, upload.array('files'), validate({ params: idParams }), async (req, res) => {
  if (!req.files?.length) throw new BadRequestError('Choose at least one file');
  await service.addKycFiles(req.valid.params.id, req.files);
  ApiResponse.created(res, null, req.files.length > 1 ? `${req.files.length} files uploaded` : 'File uploaded');
});
router.get('/:id/kyc/:kycId/file', canView, validate({ params: kycParams }), async (req, res) => {
  const filePath = await service.kycFilePath(req.valid.params.id, req.valid.params.kycId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(filePath);
});
router.delete('/:id/kyc/:kycId', canEdit, validate({ params: kycParams }), async (req, res) => {
  await service.removeKycFile(req.valid.params.id, req.valid.params.kycId, req.user);
  ApiResponse.success(res, null, 'KYC file removed');
});

export default router;
