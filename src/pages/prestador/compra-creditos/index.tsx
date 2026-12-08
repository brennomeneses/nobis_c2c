import React from 'react';
import { Alert, Button, Divider } from 'antd';
import { Link } from 'react-router-dom';
import { useMediaQuery } from 'react-responsive';
import Footer from '../../../components/prestador/footer';
import Header from '../../../components/prestador/index/header';
import HeaderMobile from '../../../components/prestador/index/headerMobile';
import { useServicePolicy } from '../../../hooks/useServicePolicy';
import { hasUnlimitedServices } from '../../../services/servicePolicy';

export default function Inicio() {
  const isMobile = useMediaQuery({ query: '(max-width: 768px)' });
  const account = useServicePolicy();
  return <>
    {isMobile ? <HeaderMobile /> : <Header />}
    <div className="container">
      <h2>Prestação de serviços</h2><Divider />
      <Alert type="info" showIcon message={hasUnlimitedServices(account.data) ? 'Serviços ilimitados' : 'Novas assinaturas indisponíveis'}
        description={hasUnlimitedServices(account.data)
          ? 'A prestação de serviços é gratuita e não exige a contratação de uma assinatura.'
          : 'Novas assinaturas estão temporariamente indisponíveis. Você pode acompanhar suas solicitações e gerenciar assinaturas existentes nas configurações.'} />
      {account.error && <p role="status">{account.error}</p>}
      <Link to="/configuracoes"><Button style={{ marginTop: 20, color: '#4C3779' }}>Voltar às configurações</Button></Link>
    </div>
    <Footer />
  </>;
}
