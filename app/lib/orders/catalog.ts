import {presentedServices} from "../service-presentation";
import {canonicalQuestionnaireForService} from "../service-questionnaires";

export const orderCatalog=presentedServices.map(service=>({
  slug:service.slug,
  name:service.name,
  description:service.description,
  price:service.price,
  currency:"USD",
  turnaround:service.turnaround,
  recurring:Boolean(service.recurring),
  inputs:service.inputs,
  standardScope:service.standardScope,
  outsideScope:service.outsideScope,
  customQuoteWhen:service.customQuoteWhen,
  options:service.options,
  questionnaire:canonicalQuestionnaireForService(service.slug)??[],
}));
