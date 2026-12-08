import React from 'react'
import ReactDOM from 'react-dom/client'
import Prestador from '../../../components/prestador/configuracoes/dados-prestador'
import Botoes from '../../../components/prestador/configuracoes/botoes-config'
import Header from '../../../components/prestador/index/header';
import { useMediaQuery } from 'react-responsive';
import HeaderMobile from '../../../components/prestador/index/headerMobile'
import Footer from '../../../components/prestador/footer'
import { Alert, Button } from 'antd';
import { useServicePolicy } from '../../../hooks/useServicePolicy';
import { hasExistingSubscription } from '../../../services/servicePolicy';

export default function Inicio() {
  const isMobile = useMediaQuery({ query: '(max-width: 768px)' });
  const account = useServicePolicy();
  return (
    <>
      {isMobile ? <HeaderMobile /> : <Header />}
      <div className='container'>
        {account.loading && <p role="status">Carregando conta...</p>}
        {account.error && <Alert type="error" showIcon message={account.error} action={<Button onClick={account.refresh}>Atualizar</Button>} />}
        <Prestador userData={account.data} />
        <Botoes hasSubscription={hasExistingSubscription(account.data)} onSubscriptionChange={account.refresh} />
        <br /><br /><br /><br />
      </div>
      <Footer />
    </>
  )
}
